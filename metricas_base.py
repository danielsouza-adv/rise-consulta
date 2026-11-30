#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Levantamento pontual sobre as bases do CEIS e do CNEP.

NÃO entra no fluxo da consulta e não grava nada em site/dados. Serve para responder uma
pergunta comercial: quantas empresas aparecem no cadastro com sanção cujo prazo já encerrou.
Esse é o universo do serviço de baixa de registro vencido.

Uso: python3 metricas_base.py
"""
import re
from collections import Counter, defaultdict
from datetime import date

from gerar_dados import baixar, iso, ler_zip_ou_csv, normalizar


def main():
    hoje = date.today()
    registros = {}
    for base in ("ceis", "cnep"):
        arq, dia = baixar(base, "bases", hoje)
        registros[base.upper()] = ler_zip_ou_csv(arq)
        print("%s baixado (arquivo de %s): %d linhas" % (base.upper(), dia, len(registros[base.upper()])))

    vigentes = defaultdict(list)     # cnpj -> sanções com prazo em aberto
    vencidas = defaultdict(list)     # cnpj -> sanções com prazo encerrado
    sem_fim = 0
    cat_vencidas = Counter()
    faixas = Counter()

    for base, linhas in registros.items():
        for linha in linhas:
            r = normalizar(linha)
            doc = re.sub(r"\D", "", r["doc"])
            if r["tipo_pessoa"].upper().startswith("F") or len(doc) != 14:
                continue                      # mesma regra da consulta: só CNPJ
            fim = iso(r["fim"])
            if not fim:
                sem_fim += 1
                vigentes[doc].append((base, r["categoria"]))
                continue
            if fim < hoje.isoformat():
                vencidas[doc].append((base, r["categoria"], fim))
                cat_vencidas[r["categoria"][:60] or "(sem categoria)"] += 1
                dias = (hoje - date.fromisoformat(fim)).days
                faixas["ate 90 dias" if dias <= 90 else
                       "90 dias a 1 ano" if dias <= 365 else
                       "1 a 3 anos" if dias <= 1095 else "mais de 3 anos"] += 1
            else:
                vigentes[doc].append((base, r["categoria"]))

    so_vencidas = set(vencidas) - set(vigentes)

    print("\n" + "=" * 64)
    print("DATA DE REFERENCIA: %s" % hoje.isoformat())
    print("=" * 64)
    print("Empresas com sancao VIGENTE ............... %7d" % len(vigentes))
    print("Sancoes vigentes .......................... %7d" % sum(len(v) for v in vigentes.values()))
    print("  (destas, sem data final informada) ...... %7d" % sem_fim)
    print("-" * 64)
    print("Sancoes com prazo JA ENCERRADO no arquivo . %7d" % sum(len(v) for v in vencidas.values()))
    print("Empresas com ao menos uma vencida ......... %7d" % len(vencidas))
    print("Empresas SO com vencidas (nada vigente) ... %7d   <<< universo do servico" % len(so_vencidas))
    print("-" * 64)
    print("Ha quanto tempo venceram:")
    for faixa in ("ate 90 dias", "90 dias a 1 ano", "1 a 3 anos", "mais de 3 anos"):
        print("  %-18s %7d" % (faixa, faixas[faixa]))
    print("-" * 64)
    print("Categorias mais comuns entre as vencidas:")
    for cat, n in cat_vencidas.most_common(8):
        print("  %7d  %s" % (n, cat))
    print("=" * 64)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
