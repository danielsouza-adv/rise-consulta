#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Consulta de elegibilidade R.I.S.E. — gerador de dados

Baixa as bases oficiais do CEIS e do CNEP (Portal da Transparência, dados abertos)
e gera arquivos JSON pequenos, separados pelos 2 primeiros dígitos do CNPJ, para a
página de consulta. Só empresas (CNPJ): registros de pessoa física são ignorados.

Uso:
    python3 gerar_dados.py --saida site/dados                 # baixa e gera
    python3 gerar_dados.py --ceis CEIS.zip --cnep CNEP.zip --saida site/dados

Requisitos: Python 3.8+, sem bibliotecas externas.
"""

import argparse
import csv
import io
import json
import os
import re
import sys
import unicodedata
import urllib.request
import zipfile
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

VERSAO = "1.3.0"
URLS = (
    "https://portaldatransparencia.gov.br/download-de-dados/{base}/{data}",
    "https://dadosabertos-download.cgu.gov.br/PortalDaTransparencia/saida/{base}/{data}_{BASE}.zip",
)
URL_TCU = "https://certidoes.apps.tcu.gov.br/api/publico/responsaveis-inidoneos/exportar-para-csv"
AGENTE = "Mozilla/5.0 (compatible; rise-consulta/%s; +https://danielssouza.com/metodo-rise/)" % VERSAO


def chave(s):
    return re.sub(r"[^A-Z0-9]", "", unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().upper())


def iso(s):
    s = str(s or "").strip()
    for fmt in ("%d/%m/%Y", "%Y-%m-%d"):
        try:
            return datetime.strptime(s[:10], fmt).date().isoformat()
        except ValueError:
            pass
    return None


def ler_zip_ou_csv(caminho):
    if caminho.lower().endswith(".zip"):
        with zipfile.ZipFile(caminho) as z:
            nome = next(n for n in z.namelist() if n.lower().endswith(".csv"))
            bruto = z.read(nome)
    else:
        with open(caminho, "rb") as f:
            bruto = f.read()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            texto = bruto.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    return list(csv.DictReader(io.StringIO(texto), delimiter=";"))


def baixar(base, pasta, hoje):
    os.makedirs(pasta, exist_ok=True)
    for atraso in range(0, 10):
        dia = (hoje - timedelta(days=atraso)).strftime("%Y%m%d")
        for modelo in URLS:
            url = modelo.format(base=base, data=dia, BASE=base.upper())
            try:
                req = urllib.request.Request(url, headers={"User-Agent": AGENTE})
                with urllib.request.urlopen(req, timeout=180) as r:
                    dados = r.read()
                if not dados.startswith(b"PK"):
                    continue
                destino = os.path.join(pasta, "%s_%s.zip" % (dia, base.upper()))
                with open(destino, "wb") as f:
                    f.write(dados)
                return destino, dia
            except Exception:
                continue
    raise RuntimeError("Não foi possível baixar o %s dos últimos 10 dias." % base.upper())


def baixar_tcu(pasta):
    """Lista de licitantes inidôneos do TCU (Lei 8.443/1992, art. 46). Falhou? A consulta sai sem ela, não para."""
    os.makedirs(pasta, exist_ok=True)
    try:
        req = urllib.request.Request(URL_TCU, headers={"User-Agent": AGENTE})
        with urllib.request.urlopen(req, timeout=120) as r:
            dados = r.read()
        if b"|" not in dados[:400]:
            raise ValueError("resposta inesperada")
        destino = os.path.join(pasta, "TCU_inidoneos.csv")
        with open(destino, "wb") as f:
            f.write(dados)
        return destino
    except Exception as e:
        print("Aviso: lista do TCU indisponível (%s); a consulta sai só com CEIS e CNEP." % e)
        return None


def ler_tcu(caminho):
    """CSV do TCU (separado por '|', primeira linha 'sep=|') -> linhas com as colunas do CEIS."""
    with open(caminho, "rb") as f:
        bruto = f.read()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            texto = bruto.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    linhas = [l for l in texto.splitlines() if l.strip() and not l.lower().startswith("sep=")]
    cab = [chave(c) for c in linhas[0].split("|")]
    def col(valores, *nomes):
        for n in nomes:
            if n in cab and cab.index(n) < len(valores):
                return valores[cab.index(n)].strip()
        return ""
    saida = []
    for l in linhas[1:]:
        v = l.split("|")
        doc = re.sub(r"\D", "", col(v, "CPFCNPJ"))
        saida.append({
            "CPF OU CNPJ DO SANCIONADO": doc, "TIPO DE PESSOA": "J" if len(doc) == 14 else "F",
            "NOME DO SANCIONADO": col(v, "NOME"), "CATEGORIA DA SANÇÃO": "Declaração de inidoneidade (TCU)",
            "DATA INÍCIO SANÇÃO": col(v, "TRANSITOEMJULGADO") or col(v, "DATADOACORDAO"),
            "DATA FINAL SANÇÃO": col(v, "DATAFINALDASANCAO"), "DATA PUBLICAÇÃO": col(v, "DATADOACORDAO"),
            "ÓRGÃO SANCIONADOR": "Tribunal de Contas da União", "UF ÓRGÃO SANCIONADOR": "",
            "ESFERA ÓRGÃO SANCIONADOR": "FEDERAL", "FUNDAMENTAÇÃO LEGAL": "Lei 8.443/1992, art. 46 (Acórdão %s)" % col(v, "ACORDAO"),
            "NÚMERO DO PROCESSO": col(v, "PROCESSO"),
        })
    return saida


CAMPOS = {
    "doc": ("CPFOUCNPJDOSANCIONADO",), "tipo_pessoa": ("TIPODEPESSOA",),
    "nome": ("RAZAOSOCIALCADASTRORECEITA", "NOMEDOSANCIONADO"),
    "categoria": ("CATEGORIADASANCAO",), "inicio": ("DATAINICIOSANCAO",), "fim": ("DATAFINALSANCAO",),
    "publicacao": ("DATAPUBLICACAO",), "orgao": ("ORGAOSANCIONADOR",), "uf_orgao": ("UFORGAOSANCIONADOR",),
    "esfera": ("ESFERAORGAOSANCIONADOR",), "fundamentacao": ("FUNDAMENTACAOLEGAL",),
    "abrangencia": ("ABRAGENCIADEFINIDAEMDECISAOJUDICIAL", "ABRANGENCIADEFINIDAEMDECISAOJUDICIAL"),
    "processo": ("NUMERODOPROCESSO",), "multa": ("VALORDAMULTA",),
}


def normalizar(row):
    por = {chave(k): (v or "").strip() for k, v in row.items() if k}
    return {campo: next((por[n] for n in nomes if por.get(n)), "") for campo, nomes in CAMPOS.items()}


def restringe(categoria):
    """Sanção que restringe licitar ou contratar (multa e publicação, não)."""
    c = chave(categoria)
    return any(x in c for x in ("IMPEDIMENTO", "PROIBICAODECONTRATAR", "SUSPENS", "INIDON"))


def gerar(registros_por_base, saida, hoje, origem, data_base=None):
    """registros_por_base: {"CEIS": [rows], "CNEP": [rows]} -> grava XX.json e meta.json.

    data_base: dia (AAAA-MM-DD) do arquivo do Portal da Transparência. É o que a página mostra
    como "base de"; sem isso, usa `hoje`.
    """
    por_prefixo = defaultdict(dict)
    total_sancoes = total_vencidas = total_tcu = 0
    # A lista do TCU repete o que o TCU já lançou no CEIS: ali entra só a empresa sem registro do TCU no CEIS.
    tcu_no_ceis = {re.sub(r"\D", "", r["doc"]) for r in map(normalizar, registros_por_base.get("CEIS", []))
                   if "TRIBUNALDECONTASDAUNIAO" in chave(r["orgao"])}
    ordem = sorted(registros_por_base, key=lambda b: b == "TCU")
    for base in ordem:
        for row in registros_por_base[base]:
            r = normalizar(row)
            doc = re.sub(r"\D", "", r["doc"])
            if base == "TCU" and doc in tcu_no_ceis:
                continue
            if r["tipo_pessoa"].upper().startswith("F") or len(doc) != 14:
                continue                                   # pessoa física nunca entra na consulta
            fim = iso(r["fim"])
            if fim and fim < hoje.isoformat():
                # Data final vencida e registro ainda no cadastro: vai em "v", separado, nunca em "s".
                # "s" é só o que está vigente, e é dela que saem veredito, prazos e lembretes.
                if base != "CEIS" or not restringe(r["categoria"]):
                    continue
                empresa = por_prefixo[doc[:2]].setdefault(doc, {"n": r["nome"], "s": []})
                v = {"b": base, "c": r["categoria"], "o": r["orgao"], "u": r["uf_orgao"], "i": iso(r["inicio"]),
                     "f": fim, "l": r["fundamentacao"]}
                if r["processo"]:
                    v["n"] = r["processo"]
                if v not in empresa.setdefault("v", []):
                    empresa["v"].append(v)
                    total_vencidas += 1
                continue
            empresa = por_prefixo[doc[:2]].setdefault(doc, {"n": r["nome"], "s": []})
            s = {"b": base, "c": r["categoria"], "o": r["orgao"], "u": r["uf_orgao"], "e": r["esfera"],
                 "i": iso(r["inicio"]), "f": fim, "p": iso(r["publicacao"]), "l": r["fundamentacao"],
                 "a": r["abrangencia"]}
            if r["processo"]:
                s["n"] = r["processo"]                     # distingue registros iguais de processos diferentes
            if r["multa"]:
                s["m"] = r["multa"]
            if s not in empresa["s"]:
                empresa["s"].append(s)
                total_sancoes += 1
                total_tcu += base == "TCU"
    os.makedirs(saida, exist_ok=True)
    for arq in os.listdir(saida):
        if re.fullmatch(r"\d{2}\.json", arq):
            os.remove(os.path.join(saida, arq))
    for prefixo in ("%02d" % i for i in range(100)):
        with open(os.path.join(saida, prefixo + ".json"), "w", encoding="utf-8") as f:
            json.dump(por_prefixo.get(prefixo, {}), f, ensure_ascii=False, separators=(",", ":"))
    meta = {"atualizado_em": datetime.now(timezone.utc).isoformat(timespec="minutes"),
            "data_referencia": hoje.isoformat(), "data_base": data_base or hoje.isoformat(), "origem": origem,
            "empresas": sum(1 for v in por_prefixo.values() for e in v.values() if e["s"]), "sancoes": total_sancoes,
            "vencidas_sem_baixa": total_vencidas, "sancoes_tcu": total_tcu, "versao": VERSAO}
    with open(os.path.join(saida, "meta.json"), "w", encoding="utf-8") as f:
        json.dump(meta, f, ensure_ascii=False, indent=1)
    return meta


def main(argv=None):
    p = argparse.ArgumentParser(description="Gera os dados da Consulta de elegibilidade R.I.S.E.")
    p.add_argument("--ceis")
    p.add_argument("--cnep")
    p.add_argument("--tcu", help="CSV da lista de inidôneos do TCU (padrão: baixa na hora)")
    p.add_argument("--sem-tcu", action="store_true", help="gera só com CEIS e CNEP")
    p.add_argument("--saida", default=os.path.join("site", "dados"))
    p.add_argument("--hoje", help="AAAA-MM-DD (padrão: hoje)")
    a = p.parse_args(argv)
    hoje = datetime.strptime(a.hoje, "%Y-%m-%d").date() if a.hoje else date.today()
    arquivos, origem, dias_base = {}, {}, []
    for base in ("ceis", "cnep"):
        arq = getattr(a, base)
        if arq:
            arquivos[base.upper()], origem[base.upper()] = arq, os.path.basename(arq)
        else:
            arq, dia = baixar(base, "bases", hoje)
            arquivos[base.upper()], origem[base.upper()] = arq, "Portal da Transparência, arquivo de %s" % dia
            dias_base.append("%s-%s-%s" % (dia[:4], dia[4:6], dia[6:8]))
            print("%s baixado (%s)" % (base.upper(), dia))
    # A página informa a data do arquivo mais antigo usado, não a hora (UTC) em que o fluxo rodou.
    data_base = min(dias_base) if dias_base else None
    registros = {b: ler_zip_ou_csv(c) for b, c in arquivos.items()}
    # com arquivos locais (testes, rodada manual), a lista do TCU só entra se vier por --tcu
    tcu = None if a.sem_tcu else (a.tcu or (baixar_tcu("bases") if not (a.ceis or a.cnep) else None))
    if tcu:
        registros["TCU"] = ler_tcu(tcu)
        origem["TCU"] = os.path.basename(tcu) if a.tcu else "TCU, lista de licitantes inidôneos de %s" % hoje.isoformat()
    meta = gerar(registros, a.saida, hoje, origem, data_base)
    print("Gerado: %d empresas, %d sanções em %s" % (meta["empresas"], meta["sancoes"], a.saida))
    return 0


if __name__ == "__main__":
    sys.exit(main())
