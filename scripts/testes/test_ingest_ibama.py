import csv, io, os, sys, tempfile, unittest, zipfile
from pathlib import Path
from unittest.mock import patch, MagicMock
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import ingest_ibama as i

class SnapshotTests(unittest.TestCase):
    def setUp(self):
        self.d=tempfile.TemporaryDirectory(); self.addCleanup(self.d.cleanup)
        self.path=Path(self.d.name)/'source.zip'
        self.header=[v[0] for v in i.FIELDS.values()]
        self.base=dict(zip(self.header,['123','0004','2010-12-12 01:02:03','1.500,00','A','B','1302603','Manaus','AM','Teste','0000123','Ativo','Amazônia','-3,10','-60,00']))
    def make(self,*parts):
        with zipfile.ZipFile(self.path,'w') as z:
            for n,rows in enumerate(parts):
                s=io.StringIO(); w=csv.DictWriter(s,fieldnames=self.header,delimiter=';'); w.writeheader(); w.writerows(rows)
                z.writestr(f'{n}.csv',s.getvalue().encode('latin-1'))
        return i.read_snapshot(self.path)
    def unpack(self,row): return dict(zip(i.COLUMNS,row))
    def test_retroactive_three_fields(self):
        first,_=self.make([self.base]); old=self.unpack(first[123]); self.assertEqual(old['data_auto'],'2010-12-12')
        newer=dict(self.base,VAL_AUTO_INFRACAO='2.501,23',DES_STATUS_FORMULARIO='Cancelado',NUM_LONGITUDE_AUTO='-61,2')
        second,_=self.make([newer]); r=self.unpack(second[123]); self.assertEqual(r['valor_auto'],'2501.23'); self.assertEqual(r['situacao'],'Cancelado'); self.assertEqual(r['geom'],'SRID=4674;POINT(-61.2 -3.1)'); self.assertEqual(r['data_auto'],old['data_auto'])
    def test_dedup_cross_csv(self):
        rows,stats=self.make([self.base],[dict(self.base,VAL_AUTO_INFRACAO='1500.00')]); self.assertEqual(len(rows),1); self.assertEqual(stats['duplicatas_identicas'],1)
    def test_conflicting_duplicate_quarantined_order_independent(self):
        b=dict(self.base,NUM_LONGITUDE_AUTO='-61'); c=dict(self.base,SEQ_AUTO_INFRACAO='124')
        for x,y in [(self.base,b),(b,self.base)]:
            rows,stats=self.make([x,c],[y]); self.assertEqual(set(rows),{124}); self.assertEqual(stats['chaves_quarentena'],1)
    def test_nulls_clear(self):
        rows,_=self.make([dict(self.base,VAL_AUTO_INFRACAO='',DES_STATUS_FORMULARIO='',NUM_LATITUDE_AUTO='',NUM_LONGITUDE_AUTO='')]); r=self.unpack(rows[123]); self.assertIsNone(r['geom']); self.assertEqual(r['geom_invalida'],'f'); self.assertIsNone(r['situacao']); self.assertIsNone(r['valor_auto'])
    def test_bad_coordinates_keep_auto_without_touching_geom(self):
        for val in ['NaN?', '91','Infinity','']:
            rows,stats=self.make([dict(self.base,NUM_LATITUDE_AUTO=val,VAL_AUTO_INFRACAO='9,99')]); r=self.unpack(rows[123])
            self.assertEqual((r['geom'],r['geom_invalida'],r['valor_auto']),(None,'t','9.99'))
            self.assertEqual((stats['chaves_quarentena'],stats['autos_geom_indisponivel']),(0,1))
    def test_bad_value_not_null(self):
        rows,stats=self.make([dict(self.base,VAL_AUTO_INFRACAO='abc')]); self.assertFalse(rows); self.assertEqual(stats['linhas_invalidas'],1); self.assertEqual(stats['invalida_valor_invalido'],1)
    def test_missing_required_column(self):
        self.header.remove('DES_STATUS_FORMULARIO'); self.base.pop('DES_STATUS_FORMULARIO')
        with self.assertRaisesRegex(ValueError,r'0\.csv: .*situacao'): self.make([self.base])
    def test_preserve_leading_zeroes(self):
        rows,_=self.make([self.base]); r=self.unpack(rows[123]); self.assertEqual(r['cd_auto'],'0004'); self.assertEqual(r['autuado_cpfcnpj'],'0000123')
    def test_export_only_no_db(self):
        self.make([self.base]);
        with patch.object(i.subprocess,'run') as run:
            self.assertEqual(i.main(['--zip',str(self.path),'--export-only','--min-autos','1']),0); run.assert_not_called()
    def test_snapshot_floor_no_db(self):
        self.make([self.base]);
        with patch.object(i.subprocess,'run') as run:
            with self.assertRaisesRegex(RuntimeError,'piso'): i.main(['--zip',str(self.path),'--min-autos','2','--apply'])
            run.assert_not_called()
    def test_export_null_and_no_ingest_at(self):
        rows,_=self.make([dict(self.base,VAL_AUTO_INFRACAO='')]); path=Path(self.d.name)/'out.csv'; i.export(rows,path)
        with path.open() as f: r=next(csv.DictReader(f)); self.assertEqual(r['valor_auto'],r'\N'); self.assertNotIn('ingest_at',r)
    def test_field_above_csv_default_limit(self):
        rows,_=self.make([dict(self.base,NOME_INFRATOR='x'*200000)]); self.assertEqual(len(self.unpack(rows[123])['autuado_nome']),200000)
    def test_missing_key_reasons(self):
        rows,stats=self.make([dict(self.base,SEQ_AUTO_INFRACAO=''),dict(self.base,SEQ_AUTO_INFRACAO='12.0')])
        self.assertFalse(rows); self.assertEqual((stats['sem_chave_vazia'],stats['sem_chave_formato'],stats['linhas_sem_chave']),(1,1,2))
    def test_quarantined_key_rows_counted(self):
        b=dict(self.base,NUM_LONGITUDE_AUTO='-61')
        rows,stats=self.make([self.base,b,self.base]); self.assertFalse(rows); self.assertEqual(stats['linhas_chave_em_quarentena'],1)
    def test_invalid_horizon_rejected_before_db(self):
        self.make([self.base])
        with patch.object(i.subprocess,'run') as run, patch('sys.stderr'):
            with self.assertRaises(SystemExit): i.main(['--zip',str(self.path),'--min-autos','1','--horizonte','2026-13-01'])
            run.assert_not_called()
    def test_remote_without_tls_rejected(self):
        self.make([self.base])
        url='postgresql://u:p@db.exemplo.org:5432/x?sslmode=disable'
        with patch.object(i.subprocess,'run') as run, patch.dict(os.environ,{'IBAMA_DATABASE_URL':url}):
            with self.assertRaisesRegex(ValueError,'TLS'): i.main(['--zip',str(self.path),'--min-autos','1'])
            run.assert_not_called()
    def test_psql_receives_horizon_and_tls(self):
        self.make([self.base])
        url='postgresql://u:p%40ss@pooler.exemplo.org:5432/postgres?sslmode=verify-full&sslrootcert=/tmp/ca.crt'
        with patch.object(i.subprocess,'run',return_value=MagicMock(returncode=0)) as run, \
             patch.dict(os.environ,{'IBAMA_DATABASE_URL':url,'PGHOSTADDR':'10.0.0.1'}):
            self.assertEqual(i.main(['--zip',str(self.path),'--min-autos','1','--horizonte','2025-08-25']),0)
        args,kw=run.call_args; env=kw['env']
        self.assertIn('horizonte_modo=data',args[0]); self.assertIn('horizonte_data=2025-08-25',args[0]); self.assertIn('apply=false',args[0])
        self.assertEqual((env['PGSSLMODE'],env['PGSSLROOTCERT'],env['PGPASSWORD'],env['PGCLIENTENCODING']),('verify-full','/tmp/ca.crt','p@ss','UTF8'))
        self.assertNotIn('PGHOSTADDR',env); self.assertNotIn(url,' '.join(args[0]))
if __name__=='__main__': unittest.main()
