#!/usr/bin/env python3
"""Gera PDF A4 do relatório Markdown atual, com gráficos de severidade."""
from pathlib import Path
import re
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import cm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Image, PageBreak, KeepTogether

HERE = Path(__file__).resolve().parent
SOURCE = HERE / "relatorio-auditoria-seguranca-2026-12-27.md"
OUT = HERE / "relatorio-auditoria-seguranca.pdf"
DONUT = HERE / "_chart_donut.png"
BAR = HERE / "_chart_bar.png"

def footer(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(colors.HexColor("#64748B"))
    canvas.drawString(2*cm, 1.2*cm, "Relatório de Auditoria de Segurança — Fiado Pro")
    canvas.drawRightString(A4[0]-2*cm, 1.2*cm, f"Página {doc.page}")
    canvas.restoreState()

def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

def inline(s):
    s = esc(s)
    s = re.sub(r"`([^`]+)`", r'<font name="Courier">\1</font>', s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    return s

def build():
    fig, ax = plt.subplots(figsize=(4.4, 3.1))
    ax.pie([2], colors=["#D97706"], startangle=90, wedgeprops={"width": .36, "edgecolor": "white"})
    ax.text(0, 0, "2\npendentes", ha="center", va="center", fontsize=11, weight="bold")
    fig.savefig(DONUT, dpi=180, bbox_inches="tight", transparent=True); plt.close(fig)
    fig, ax = plt.subplots(figsize=(6.4, 2.7))
    ax.barh(["Isolamento", "Permissões", "IDOR", "Segredos", "XSS"], [0,0,0,2,0], color="#D97706")
    ax.set_xlim(0, 2.3); ax.set_xlabel("Achados pendentes"); ax.grid(axis="x", alpha=.2); ax.set_axisbelow(True)
    fig.tight_layout(); fig.savefig(BAR, dpi=180, bbox_inches="tight"); plt.close(fig)
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(name="H1x", parent=styles["Heading1"], textColor=colors.HexColor("#0F172A"), spaceBefore=10, spaceAfter=8))
    styles.add(ParagraphStyle(name="H2x", parent=styles["Heading2"], textColor=colors.HexColor("#1E3A5F"), spaceBefore=8, spaceAfter=5))
    styles.add(ParagraphStyle(name="Bodyx", parent=styles["BodyText"], fontSize=8.6, leading=12, spaceAfter=4))
    story = [Spacer(1, 4*cm), Paragraph("Relatório de Auditoria de Segurança", ParagraphStyle(name="Cover", parent=styles["Title"], alignment=TA_CENTER, fontSize=24, leading=30)), Paragraph("Fiado Pro", ParagraphStyle(name="Project", parent=styles["Heading2"], alignment=TA_CENTER, textColor=colors.HexColor("#059669"))), Spacer(1, 1*cm), Paragraph("Nova rodada: 27/12/2026 · rodada anterior: 06/09/2026", ParagraphStyle(name="Date", parent=styles["Bodyx"], alignment=TA_CENTER)), Paragraph("Escopo: código atual da main após merge 39dfc58", ParagraphStyle(name="Scope", parent=styles["Bodyx"], alignment=TA_CENTER)), PageBreak()]
    story += [Paragraph("Resumo executivo", styles["H1x"]), Paragraph("2 achados médios remanescentes · 0 altos · 0 críticos. Um achado histórico de credencial e a proteção de CPF dependem de decisão/ação do responsável.", styles["Bodyx"]), Image(str(DONUT), width=7*cm, height=4.6*cm), Image(str(BAR), width=15*cm, height=6.3*cm)]
    lines = SOURCE.read_text(encoding="utf-8").splitlines()
    in_table = False
    table_rows = []
    for raw in lines:
        line = raw.strip()
        if not line: continue
        if line.startswith("|"):
            if re.match(r"\|[-: |]+\|$", line): continue
            cells = [c.strip() for c in line.strip("|").split("|")]
            if not in_table:
                in_table = True; story.append(Spacer(1, 5));
            table_rows.append(cells)
            continue
        if in_table:
            for row in table_rows:
                story.append(Paragraph("  |  ".join(inline(c) for c in row), styles["Bodyx"]))
            table_rows = []; in_table = False
        if line.startswith("# "): story.append(Paragraph(inline(line[2:]), styles["H1x"]))
        elif line.startswith("## "): story.append(Paragraph(inline(line[3:]), styles["H1x"]))
        elif line.startswith("### "): story.append(Paragraph(inline(line[4:]), styles["H2x"]))
        elif line.startswith("- "): story.append(Paragraph("• " + inline(line[2:]), styles["Bodyx"]))
        elif re.match(r"\d+\. ", line): story.append(Paragraph(inline(line), styles["Bodyx"]))
        elif line.startswith("---"): story.append(Spacer(1, 4))
        else: story.append(Paragraph(inline(line), styles["Bodyx"]))
    doc = SimpleDocTemplate(str(OUT), pagesize=A4, rightMargin=2*cm, leftMargin=2*cm, topMargin=1.8*cm, bottomMargin=2*cm, title="Auditoria de Segurança — Fiado Pro")
    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    for path in (DONUT, BAR): path.unlink(missing_ok=True)
    print(OUT)

if __name__ == "__main__": build()
