#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Quantos registros do CEIS e do CNEP citam cada lei, e o recorte da Lei das Estatais.

Pergunta comercial que motivou: a Lei 13.303/2016 abre uma rota de saída sem prazo mínimo
(art. 37, § 2º). Quantas empresas isso alcança, e quais estatais mais sancionam.

NÃO entra no fluxo da consulta: não grava nada em site/dados, só imprime no log.

Uso: python3 metricas_leis.py
"""
import re
from collections import Counter, defaultdict
from datetime import date

from gerar_dados import baixar, iso, ler_zip_ou_csv, normalizar

# Cada lei e as formas como aparece no campo FUNDAMENTACAO LEGAL, com e sem separador de milhar.
LEIS = [
    ("Lei 13.303/2016 (Estatais)", (r"13\.?303",)),
    ("Lei 14.133/2021", (r"14\.?133",)),
    ("Lei 8.666/1993", (r"8\.?666",)),
    ("Lei 10.520/2002", (r"10\.?520",)),
    ("Lei 12.846/2013 (Anticorrupção)", (r"12\.?846",)),
]


def main():
    hoje = date.today().isoformat()
    linhas = []
    for base in ("ceis", "cnep"):
        arq, dia = baixar(base, "bases", date.today())
        brutas = ler_zip_ou_csv(arq)
        print("%s baixado (arquivo de %s): %d linhas" % (base.upper(), dia, len(brutas)))
        linhas += [(base.upper(), r) for r in brutas]

    # só pessoa jurídica, mesma regra da consulta
    regs = []
    for base, bruta in linhas:
        r = normalizar(bruta)
        doc = re.sub(r"\D", "", r["doc"])
        if r["tipo_pessoa"].upper().startswith("F") or len(doc) != 14:
            continue
        fim = iso(r["fim"])
        r["_doc"], r["_base"] = doc, base
        r["_vigente"] = (not fim) or fim >= hoje
        regs.append(r)

    print("\nRegistros de CNPJ considerados: %d (data de referência: %s)" % (len(regs), hoje))
    print("=" * 72)
    print("%-34s %9s %9s %9s %9s" % ("LEI CITADA NA FUNDAMENTAÇÃO", "registros", "vigentes", "vencidas", "empresas"))
    print("-" * 72)

    alvo = []
    for rotulo, padroes in LEIS:
        rx = re.compile("|".join(padroes))
        hits = [r for r in regs if rx.search(r["fundamentacao"])]
        vig = [r for r in hits if r["_vigente"]]
        print("%-34s %9d %9d %9d %9d" % (rotulo, len(hits), len(vig),
                                         len(hits) - len(vig), len(set(r["_doc"] for r in hits))))
        if rotulo.startswith("Lei 13.303"):
            alvo = hits

    sem = [r for r in regs if not any(re.search("|".join(p), r["fundamentacao"]) for _, p in LEIS)]
    print("%-34s %9d" % ("(nenhuma das acima / em branco)", len(sem)))
    print("=" * 72)

    if not alvo:
        print("Nenhum registro cita a Lei 13.303.")
        return 0

    vig = [r for r in alvo if r["_vigente"]]
    print("\nRECORTE DA LEI DAS ESTATAIS")
    print("-" * 72)
    print("Registros que a citam ............. %6d" % len(alvo))
    print("  vigentes ........................ %6d  (empresas: %d)" % (len(vig), len(set(r["_doc"] for r in vig))))
    print("  com prazo ja encerrado .......... %6d" % (len(alvo) - len(vig)))
    print("Empresas distintas no total ....... %6d" % len(set(r["_doc"] for r in alvo)))

    print("\nCategorias (registros vigentes):")
    for cat, n in Counter((r["categoria"][:58] or "(em branco)") for r in vig).most_common(8):
        print("  %6d  %s" % (n, cat))

    print("\nQuem mais sanciona (registros vigentes):")
    for org, n in Counter((r["orgao"][:58] or "(em branco)") for r in vig).most_common(12):
        print("  %6d  %s" % (n, org))

    print("\nPor esfera (registros vigentes):")
    for esf, n in Counter((r["esfera"] or "(em branco)") for r in vig).most_common():
        print("  %6d  %s" % (n, esf))

    print("=" * 72)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
