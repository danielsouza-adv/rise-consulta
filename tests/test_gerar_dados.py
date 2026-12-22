# -*- coding: utf-8 -*-
import csv, io, json, os, shutil, sys, tempfile, unittest, zipfile
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
import gerar_dados as g  # noqa: E402

CAB = ["CADASTRO", "TIPO DE PESSOA", "CPF OU CNPJ DO SANCIONADO", "NOME DO SANCIONADO",
       "RAZÃO SOCIAL - CADASTRO RECEITA", "CATEGORIA DA SANÇÃO", "DATA INÍCIO SANÇÃO", "DATA FINAL SANÇÃO",
       "DATA PUBLICAÇÃO", "ÓRGÃO SANCIONADOR", "UF ÓRGÃO SANCIONADOR", "ESFERA ÓRGÃO SANCIONADOR",
       "FUNDAMENTAÇÃO LEGAL", "VALOR DA MULTA", "NÚMERO DO PROCESSO"]


class TestGerar(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()

    def tearDown(self):
        shutil.rmtree(self.d, ignore_errors=True)

    def zipar(self, nome, linhas):
        buf = io.StringIO()
        w = csv.writer(buf, delimiter=";", quoting=csv.QUOTE_ALL)
        w.writerow(CAB)
        w.writerows(linhas)
        p = os.path.join(self.d, nome)
        with zipfile.ZipFile(p, "w") as z:
            z.writestr("x.csv", buf.getvalue().encode("cp1252"))
        return p

    def test_gera_por_prefixo_sem_pessoa_fisica(self):
        ceis = self.zipar("c.zip", [
            ["CEIS", "J", "11.222.333/0001-81", "ALFA LTDA", "ALFA LTDA", "Suspensão", "01/01/2026", "01/01/2027",
             "02/01/2026", "Prefeitura", "SP", "MUNICIPAL", "Lei 8.666", "", "P-1"],
            ["CEIS", "J", "11.222.333/0001-81", "ALFA LTDA", "ALFA LTDA", "Suspensão", "01/01/2023", "01/01/2024",
             "02/01/2023", "Prefeitura", "SP", "MUNICIPAL", "Lei 8.666", "", "P-0"],   # vencida
            ["CEIS", "F", "123.456.789-09", "FULANO", "", "Impedimento", "01/01/2026", "", "", "X", "SP", "", "", "", ""],
        ])
        cnep = self.zipar("n.zip", [["CNEP", "J", "45111333000126", "GAMA LTDA", "GAMA LTDA", "Multa", "01/01/2026",
                                    "", "05/01/2026", "CGU", "DF", "FEDERAL", "Lei 12.846", "150000,00", ""]])
        saida = os.path.join(self.d, "dados")
        g.main(["--ceis", ceis, "--cnep", cnep, "--saida", saida, "--hoje", "2026-10-20"])
        arquivos = sorted(os.listdir(saida))
        self.assertEqual(len(arquivos), 101)                     # 00..99 + meta.json
        d11 = json.load(open(os.path.join(saida, "11.json"), encoding="utf-8"))
        self.assertEqual(len(d11["11222333000181"]["s"]), 1)       # só a vigente
        self.assertEqual([v["f"] for v in d11["11222333000181"]["v"]], ["2024-01-01"])   # a vencida, à parte
        d45 = json.load(open(os.path.join(saida, "45.json"), encoding="utf-8"))
        self.assertEqual(d45["45111333000126"]["s"][0]["m"], "150000,00")
        tudo = "".join(open(os.path.join(saida, a), encoding="utf-8").read() for a in arquivos)
        self.assertNotIn("12345678909", tudo)
        self.assertNotIn("FULANO", tudo)
        meta = json.load(open(os.path.join(saida, "meta.json"), encoding="utf-8"))
        self.assertEqual((meta["empresas"], meta["sancoes"]), (2, 2))
        self.assertEqual(d11["11222333000181"]["s"][0]["n"], "P-1")   # número do processo vai para a página
        self.assertNotIn("n", d45["45111333000126"]["s"][0])          # sem processo, sem chave

    def test_vencida_sem_baixa_vai_separada_e_nao_conta_como_vigente(self):
        def linha(cat, fim, base="CEIS", doc="11.222.333/0001-81"):
            return [base, "J", doc, "ALFA LTDA", "ALFA LTDA", cat, "01/01/2023", fim, "02/01/2023", "Prefeitura", "SP",
                    "MUNICIPAL", "Lei 8.666", "", "P-1"]
        ceis = self.zipar("c.zip", [
            linha("Declaração de Inidoneidade sem prazo determinado", "01/01/2025"),
            linha("Impedimento/proibição de contratar com prazo determinado", "02/02/2026"),
            linha("Impedimento/proibição de contratar com prazo determinado", "02/02/2026"),          # repetida
            linha("Suspensão", "10/11/2026", doc="45.111.333/0001-26"),                               # termina hoje: vigente
            linha("Outra coisa", "01/01/2025", doc="33.000.167/0001-01")])                            # não restringe
        cnep = self.zipar("n.zip", [linha("Multa", "01/01/2025", "CNEP"),
                                    linha("Suspensão", "01/01/2025", "CNEP", "33.000.167/0001-01")])  # CNEP fica fora
        saida = os.path.join(self.d, "dados")
        meta = g.gerar({"CEIS": g.ler_zip_ou_csv(ceis), "CNEP": g.ler_zip_ou_csv(cnep)}, saida, g.date(2026, 11, 10), {})
        ler = lambda p: json.load(open(os.path.join(saida, p + ".json"), encoding="utf-8"))
        emp = ler("11")["11222333000181"]
        self.assertEqual(emp["s"], [])
        self.assertEqual(sorted(v["f"] for v in emp["v"]), ["2025-01-01", "2026-02-02"])
        self.assertNotIn("v", ler("45")["45111333000126"])
        self.assertEqual(ler("33"), {})
        self.assertEqual((meta["empresas"], meta["sancoes"], meta["vencidas_sem_baixa"]), (1, 1, 2))

    def test_processos_diferentes_nao_sao_fundidos_e_iguais_sao(self):
        linha = ["CEIS", "J", "11.222.333/0001-81", "ALFA LTDA", "ALFA LTDA", "Impedimento", "31/03/2026", "31/03/2029",
                 "01/04/2026", "Prefeitura", "RS", "MUNICIPAL", "Lei 14133 - art. 156, III", ""]
        ceis = self.zipar("c.zip", [linha + ["P-1"], linha + ["P-2"], linha + ["P-2"]])
        cnep = self.zipar("n.zip", [])
        saida = os.path.join(self.d, "dados")
        g.main(["--ceis", ceis, "--cnep", cnep, "--saida", saida, "--hoje", "2026-11-10"])
        s = json.load(open(os.path.join(saida, "11.json"), encoding="utf-8"))["11222333000181"]["s"]
        self.assertEqual(sorted(x["n"] for x in s), ["P-1", "P-2"])

    def test_data_base_e_a_do_arquivo_e_nao_a_hora_em_que_rodou(self):
        saida = os.path.join(self.d, "dados")
        meta = g.gerar({"CEIS": [], "CNEP": []}, saida, g.date(2026, 11, 11), {}, data_base="2026-11-10")
        self.assertEqual(meta["data_base"], "2026-11-10")
        meta = g.gerar({"CEIS": [], "CNEP": []}, saida, g.date(2026, 11, 11), {})
        self.assertEqual(meta["data_base"], "2026-11-11")             # arquivos locais: cai na data informada


    def test_lista_do_tcu_entra_so_quando_o_tcu_nao_lancou_no_ceis(self):
        tcu = os.path.join(self.d, "tcu.csv")
        with open(tcu, "w", encoding="latin-1") as f:
            f.write("sep=|\nNome|CPF/CNPJ|UF|Município|Processo|Link do processo|Acórdão|Data do acórdão|Link dos acórdãos|Trânsito em julgado|Data final da sanção|\n"
                    "FORA DO CEIS LTDA|11.222.333/0001-81|PB|JOAO PESSOA|000.111/2023-4|x|1234/2024|10/04/2024|y|21/02/2026|21/02/2031|\n"
                    "JA NO CEIS LTDA|11.444.777/0001-61|CE|FORTALEZA|000.222/2017-1|x|99/2017|06/12/2017|y|30/03/2023|30/03/2028|\n"
                    "VENCIDA LTDA|22.333.444/0001-05|DF|BRASILIA|000.333/2015-0|x|1/2015|01/02/2015|y|01/02/2016|01/02/2021|\n"
                    "PESSOA FISICA|123.456.789-09|DF|BRASILIA|000.444/2020-9|x|2/2020|01/02/2020|y|01/02/2021|01/02/2030|\n")
        ceis = g.ler_zip_ou_csv(self.zipar("c.zip", [
            ["CEIS", "J", "11444777000161", "JA NO CEIS LTDA", "", "Declaração de Inidoneidade", "30/03/2023", "30/03/2028",
             "30/03/2023", "TRIBUNAL DE CONTAS DA UNIÃO", "DF", "FEDERAL", "Lei 8443/1992, art. 46", "", "000.222/2017-1"]]))
        meta = g.gerar({"TCU": g.ler_tcu(tcu), "CEIS": ceis}, self.d, g.date(2026, 12, 21), {})
        with open(os.path.join(self.d, "11.json"), encoding="utf-8") as f:
            dados = json.load(f)
        fora = dados["11222333000181"]["s"]
        self.assertEqual(len(fora), 1)
        self.assertEqual((fora[0]["b"], fora[0]["i"], fora[0]["f"], fora[0]["e"]), ("TCU", "2026-02-21", "2031-02-21", "FEDERAL"))
        self.assertIn("8.443", fora[0]["l"])
        self.assertEqual([s["b"] for s in dados["11444777000161"]["s"]], ["CEIS"])      # sem duplicar
        with open(os.path.join(self.d, "22.json"), encoding="utf-8") as f:
            self.assertNotIn("22333444000105", json.load(f))                           # vencida do TCU não entra
        self.assertEqual(meta["sancoes_tcu"], 1)


if __name__ == "__main__":
    unittest.main()
