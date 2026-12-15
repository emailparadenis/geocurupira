"""Conciliação integral SIFISC. Por padrão exporta ou audita; --apply é explícito.
Requer psql e IBAMA_DATABASE_URL (Supavisor em modo sessão, porta 5432, ou conexão
direta com o add-on de IPv4). Atualiza todos os autos já existentes no banco e só
insere autos novos dentro do horizonte escolhido (--horizonte).
Nenhum arquivo de dados deve ser publicado: contém dados pessoais.
"""
from __future__ import annotations
import argparse
import csv
import hashlib
import io
import logging
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile
from collections import Counter
from datetime import date, datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from urllib.request import urlopen
from urllib.parse import urlsplit, unquote, parse_qs

URL = 'https://stibamadadosabertosprd.blob.core.windows.net/dados-abertos/dados/SIFISC/auto_infracao/auto_infracao/auto_infracao_csv.zip'
FIELDS = {
 'seq_auto': ('SEQ_AUTO_INFRACAO',), 'cd_auto': ('NUM_AUTO_INFRACAO','CD_AUTO_INFRACAO'),
 'data_auto': ('DAT_HORA_AUTO_INFRACAO','DT_HORA_AUTO_INFRACAO'),
 'valor_auto': ('VAL_AUTO_INFRACAO',), 'tipo_auto': ('TIPO_AUTO',), 'tipo_multa': ('TIPO_MULTA',),
 'municipio_ibge': ('COD_MUNICIPIO','CD_MUNICIPIO_IBGE'), 'municipio_nome': ('MUNICIPIO',),
 'uf': ('UF',), 'autuado_nome': ('NOME_INFRATOR',), 'autuado_cpfcnpj': ('CPF_CNPJ_INFRATOR',),
 'situacao': ('DES_STATUS_FORMULARIO',), 'bioma': ('DS_BIOMAS_ATINGIDOS','DES_BIOMA','BIOMA'),
 'lat': ('NUM_LATITUDE_AUTO','LATITUDE'), 'lng': ('NUM_LONGITUDE_AUTO','LONGITUDE'),
}
# geom_invalida so existe no staging: 't' quando a fonte traz coordenada incompleta
# ou invalida. O auto entra na conciliacao, mas a geometria gravada nao e tocada.
COLUMNS = tuple(k for k in FIELDS if k not in ('lat','lng')) + ('geom', 'geom_invalida')
NULL = r'\N'
LOCAL_HOSTS = ('localhost', '127.0.0.1', '::1')
LOG = logging.getLogger('ingest_ibama')
# O ZIP real tem campos acima do limite padrao do modulo csv (131.072 caracteres),
# que o pandas do pipeline anterior aceitava sem aviso.
csv.field_size_limit(min(sys.maxsize, 2**31 - 1))

def clean(v):
    s = (v or '').strip()
    if s.lower() in ('','nan','none','null'): return None
    if s == NULL or '\x00' in s: raise ValueError('texto invalido')
    return s

def number(v, campo='numero'):
    if v is None: return None
    try:
        d = Decimal(v.replace('.', '').replace(',', '.') if ',' in v else v)
    except InvalidOperation: raise ValueError(f'{campo} invalido') from None
    if not d.is_finite(): raise ValueError(f'{campo} nao finito')
    return d

def canonical(d):
    return '0' if d == 0 else format(d.normalize(), 'f')

def key(v):
    if v is None or not re.fullmatch(r'[0-9]+', v): raise ValueError('seq invalido')
    n = int(v)
    if not 0 < n <= 9223372036854775807: raise ValueError('seq fora da faixa')
    return n

def mapping(headers, member='?'):
    h = {x.strip().upper(): x for x in headers}
    m = {k: next((h[a] for a in aliases if a in h), None) for k, aliases in FIELDS.items()}
    missing = [k for k,v in m.items() if v is None]
    if missing: raise ValueError(f'{member}: colunas ausentes: ' + ', '.join(missing))
    return m

def normalize(raw, m):
    if None in raw or any(raw.get(c) is None for c in m.values()): raise ValueError('linha CSV incompleta')
    r = {k: clean(raw[v]) for k,v in m.items()}
    r['seq_auto'] = key(r['seq_auto'])
    if r['data_auto'] is None: raise ValueError('data ausente')
    try: r['data_auto'] = datetime.fromisoformat(r['data_auto']).date().isoformat()
    except ValueError: raise ValueError('data nao ISO') from None
    val = number(r['valor_auto'], 'valor')
    if val is not None:
        try: val = val.quantize(Decimal('.01'), rounding=ROUND_HALF_UP)
        except InvalidOperation: raise ValueError('valor fora da faixa') from None
        if abs(val) >= Decimal('1000000000000'): raise ValueError('valor fora da faixa')
        r['valor_auto'] = '0.00' if val == 0 else format(val,'f')
    bruto = (r.pop('lat'), r.pop('lng'))
    r['geom'], r['geom_invalida'] = None, 'f'
    if bruto != (None, None):
        try:
            lat, lng = (number(v, 'coordenada') for v in bruto)
            if lat is None or lng is None or abs(lat)>90 or abs(lng)>180: raise ValueError
            r['geom'] = f'SRID=4674;POINT({canonical(lng)} {canonical(lat)})'
        except ValueError:
            r['geom_invalida'] = 't'
    for k,n in [('municipio_ibge',7),('uf',2)]:
        if r[k] is not None and len(r[k])>n: raise ValueError(f'{k} excede tamanho')
    return tuple(r[k] for k in COLUMNS)

def read_snapshot(path):
    rows, rejected, stats = {}, set(), Counter()
    with zipfile.ZipFile(path) as z:
        members = sorted(n for n in z.namelist() if n.lower().endswith('.csv'))
        if not members: raise ValueError('ZIP sem CSV')
        for member in members:
            with z.open(member) as b, io.TextIOWrapper(b, encoding='latin-1', newline='') as f:
                reader = csv.DictReader(f, delimiter=';')
                m = mapping(reader.fieldnames or [], member)
                try:
                    for raw in reader:
                        stats['linhas_fonte'] += 1
                        try: seq = key(clean(raw.get(m['seq_auto'])))
                        except ValueError:
                            bruto = (raw.get(m['seq_auto']) or '').strip()
                            stats['linhas_sem_chave'] += 1; stats['sem_chave_' + ('vazia' if not bruto else 'formato')] += 1; continue
                        try: row = normalize(raw,m)
                        except ValueError as e:
                            # Motivos sao mensagens fixas do normalize, sem conteudo das linhas.
                            stats['invalida_' + str(e).replace(' ', '_')] += 1
                            rejected.add(seq); rows.pop(seq,None); stats['linhas_invalidas'] += 1; continue
                        if seq in rejected: stats['linhas_chave_em_quarentena'] += 1; continue
                        if seq in rows:
                            if rows[seq] == row: stats['duplicatas_identicas'] += 1
                            else:
                                rejected.add(seq); rows.pop(seq); stats['conflitos_duplicados'] += 1
                        else: rows[seq] = row
                except csv.Error as e:
                    raise ValueError(f'{member}: linha {reader.line_num}: {e}') from None
    stats['autos_elegiveis'] = len(rows)
    stats['autos_geom_indisponivel'] = sum(1 for r in rows.values() if r[-1] == 't')
    stats['chaves_quarentena'] = len(rejected)
    return rows, stats

def export(rows, path):
    with open(path,'x',encoding='utf-8',newline='') as f:
        os.chmod(path,0o600)
        w = csv.writer(f); w.writerow(COLUMNS)
        for row in rows.values(): w.writerow([NULL if x is None else x for x in row])

def download(path):
    for attempt in range(4):
        try:
            with urlopen(os.getenv('IBAMA_AUTOS_URL') or URL,timeout=300) as r, open(path,'wb') as f:
                shutil.copyfileobj(r,f,1024*1024)
            return
        except OSError:
            path.unlink(missing_ok=True)
            if attempt == 3: raise RuntimeError('falha de download apos 4 tentativas') from None
            time.sleep(2**(attempt+1))

def horizonte(v):
    """'banco' = menor data_auto já gravada; 'integral' = toda a série; ou AAAA-MM-DD."""
    if v in ('banco','integral'): return v, '1900-01-01'
    try: return 'data', date.fromisoformat(v).isoformat()
    except ValueError: raise argparse.ArgumentTypeError('use banco, integral ou AAAA-MM-DD') from None

def pg_env(dsn):
    u = urlsplit(dsn)
    if u.scheme not in ('postgres','postgresql') or not all((u.hostname,u.username,u.password,u.path.strip('/'))):
        raise ValueError('IBAMA_DATABASE_URL deve ser URI PostgreSQL completa')
    q = parse_qs(u.query)
    if set(q)-{'sslmode','sslrootcert'}: raise ValueError('parametros de URI nao suportados')
    sslmode = q.get('sslmode',['require'])[0]
    # TLS obrigatorio; 'disable' so para banco descartavel na propria maquina.
    if sslmode not in ('require','verify-ca','verify-full') and not (sslmode == 'disable' and u.hostname in LOCAL_HOSTS):
        raise ValueError('TLS obrigatorio')
    env = os.environ.copy()
    for k in ('PGSERVICE','PGSERVICEFILE','PGHOSTADDR','PGOPTIONS','PGPASSFILE'): env.pop(k, None)
    env.update(PGHOST=u.hostname, PGPORT=str(u.port or 5432), PGUSER=unquote(u.username),
               PGPASSWORD=unquote(u.password), PGDATABASE=unquote(u.path.lstrip('/')),
               PGSSLMODE=sslmode, PGCONNECT_TIMEOUT='30', PGCLIENTENCODING='UTF8')
    if 'sslrootcert' in q: env['PGSSLROOTCERT'] = q['sslrootcert'][0]
    return env

def main(argv=None):
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--zip',type=Path,help='snapshot local, para teste/reproducao')
    p.add_argument('--full',action='store_true',help='compatibilidade; integral e o padrao')
    p.add_argument('--apply',action='store_true',help='autoriza escrita no banco apontado')
    p.add_argument('--export-only',action='store_true',help='somente normalizar; sem conexao SQL')
    p.add_argument('--min-autos',type=int,default=600000,help='piso de seguranca ajustavel em homologacao')
    p.add_argument('--horizonte',type=horizonte,default=os.getenv('IBAMA_HORIZONTE') or 'banco',
                   help="insercao de autos novos: banco (padrao; em tabela vazia equivale a integral), integral ou AAAA-MM-DD. Atualizacoes valem para todo auto ja gravado")
    try:  # .env local, como nos demais scripts; opcional para manter o CI so com stdlib
        from dotenv import load_dotenv; load_dotenv()
    except ImportError: pass
    a=p.parse_args(argv)
    if isinstance(a.horizonte,str): a.horizonte = horizonte(a.horizonte)
    if a.apply and a.export_only: p.error('--apply e --export-only sao excludentes')
    if a.min_autos<1: p.error('--min-autos deve ser positivo')
    logging.basicConfig(level=logging.INFO,format='%(levelname)s %(message)s')
    sql=Path(__file__).resolve().with_name('validar_ibama.sql')
    with tempfile.TemporaryDirectory(prefix='ibama-') as d:
        root=Path(d); source=a.zip.resolve() if a.zip else root/'fonte.zip'
        if not a.zip: download(source)
        with source.open('rb') as f: LOG.info('sha256_fonte=%s',hashlib.file_digest(f,'sha256').hexdigest())
        rows, stats=read_snapshot(source); LOG.info('metricas=%s',dict(stats))
        if len(rows)<a.min_autos: raise RuntimeError('snapshot abaixo do piso; abortado')
        if a.export_only: return 0
        dsn=os.getenv('IBAMA_DATABASE_URL')
        if not dsn: raise RuntimeError('IBAMA_DATABASE_URL ausente; nenhuma escrita')
        env=pg_env(dsn)  # valida a URI antes de gravar o CSV transitorio
        export(rows,root/'ibama_snapshot.csv'); del rows
        modo, data_h = a.horizonte
        LOG.info('horizonte_insercao=%s %s', modo, data_h if modo == 'data' else '')
        # DSN nao aparece nos argumentos nem nos logs do processo.
        result=subprocess.run(['psql','-X','-v','ON_ERROR_STOP=1','-v',f'apply={str(a.apply).lower()}',
                               '-v',f'horizonte_modo={modo}','-v',f'horizonte_data={data_h}',
                               '-f',str(sql)],cwd=root,env=env,stderr=subprocess.PIPE,check=False)
        if result.returncode:
            # COPY pode incluir dados pessoais no stderr; nao publicar em Actions.
            raise RuntimeError(f'psql falhou (codigo {result.returncode}); detalhes suprimidos por privacidade')
    return 0

if __name__=='__main__': raise SystemExit(main())
