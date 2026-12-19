from datetime import datetime
from io import BytesIO
from pathlib import Path

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image, KeepTogether

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
except Exception:
    pass

NAVY = colors.HexColor("#15407A")
GOLD = colors.HexColor("#E5A93C")
CLUB = "Sport Clube Corral Formação"

_ss = getSampleStyleSheet()
H1 = ParagraphStyle("h1", parent=_ss["Title"], textColor=NAVY, fontSize=18, alignment=0, spaceAfter=4)
H2 = ParagraphStyle("h2", parent=_ss["Heading2"], textColor=NAVY, fontSize=12, spaceBefore=10, spaceAfter=4, keepWithNext=1)
P = ParagraphStyle("p", parent=_ss["BodyText"], fontSize=9.5, leading=13)
SMALL = ParagraphStyle("s", parent=P, textColor=colors.HexColor("#64748b"), fontSize=8.5)


def _esc(s):
    return str(s if s is not None else "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def _table(rows, widths=None, header=True, color=None, total=False):
    data = [[Paragraph(_esc(c), P) for c in r] for r in rows]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    st = [("LINEBELOW", (0, 0), (-1, -1), 0.4, colors.HexColor("#e2e8f0")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
          ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#e2e8f0")), ("ROUNDEDCORNERS", [5, 5, 5, 5]),
          ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#f8fafc")])]
    if header:
        st += [("BACKGROUND", (0, 0), (-1, 0), color or NAVY), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white)]
    if total:
        st += [("BACKGROUND", (0, -1), (-1, -1), colors.HexColor("#f1f5f9"))]
        for c in data[-1]:
            c.style = ParagraphStyle("tc", parent=P, fontName="Helvetica-Bold", textColor=NAVY)
    t.setStyle(TableStyle(st))
    if header:
        for c in data[0]:
            c.style = ParagraphStyle("hc", parent=P, textColor=colors.white, fontName="Helvetica-Bold")
    return t


def _decorate(title):
    def draw(canvas, doc):
        canvas.saveState()
        w, h = A4
        canvas.setFillColor(NAVY)
        canvas.rect(0, h - 9 * mm, w, 9 * mm, fill=1, stroke=0)
        canvas.setFillColor(GOLD)
        canvas.rect(0, h - 9.8 * mm, w, 0.8 * mm, fill=1, stroke=0)
        canvas.setFont("Helvetica-Bold", 7.5)
        canvas.setFillColor(colors.white)
        canvas.drawString(16 * mm, h - 5.8 * mm, CLUB.upper())
        canvas.setFont("Helvetica", 7.5)
        canvas.drawRightString(w - 16 * mm, h - 5.8 * mm, title[:95])
        canvas.setFillColor(colors.HexColor("#94a3b8"))
        canvas.setFont("Helvetica", 7)
        canvas.drawString(16 * mm, 8 * mm, f"Gerado em {datetime.now().strftime('%d/%m/%Y %H:%M')} · Team Managers")
        canvas.drawRightString(w - 16 * mm, 8 * mm, f"Página {doc.page}")
        canvas.restoreState()
    return draw


def _build(story, title=""):
    buf = BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=16 * mm,
                            bottomMargin=16 * mm, title=title or CLUB, author=CLUB)
    deco = _decorate(title or CLUB)
    doc.build(story, onFirstPage=deco, onLaterPages=deco)
    return buf.getvalue()


def _header(title, sub):
    return [Paragraph(CLUB.upper(), ParagraphStyle("c", parent=SMALL, textColor=GOLD, fontName="Helvetica-Bold")),
            Paragraph(_esc(title), H1), Paragraph(_esc(sub), SMALL), Spacer(1, 6)]


def match_label(m):
    return f"SC Corral vs {m.get('opponent')}" if m.get("home_away") == "home" else f"{m.get('opponent')} vs SC Corral"


def eur(n):
    return f"{(n or 0):,.2f} €".replace(",", "X").replace(".", ",").replace("X", ".")


def _jpeg(im):
    im = im.convert("RGB")
    im.thumbnail((1400, 1400))
    buf = BytesIO()
    im.save(buf, "JPEG", quality=78)
    buf.seek(0)
    return buf, im.width, im.height


def to_images(data: bytes, ctype: str, filename: str = ""):
    """Convert an uploaded file (image or PDF) into JPEG pages for embedding."""
    if "pdf" in ctype or filename.lower().endswith(".pdf"):
        import pypdfium2 as pdfium
        doc = pdfium.PdfDocument(data)
        pages = [_jpeg(doc[i].render(scale=1.6).to_pil()) for i in range(min(len(doc), 4))]
        doc.close()
        return pages
    return [_jpeg(PILImage.open(BytesIO(data)))]


MAX_W, MAX_H = 84 * mm, 95 * mm


def _img(page, max_w=MAX_W, max_h=MAX_H):
    buf, w, h = page
    s = min(max_w / w, max_h / h)
    buf.seek(0)
    return Image(buf, width=w * s, height=h * s)


def gallery(title, refs, imgs, captions=None):
    """Grid of photos (2 per row), each optionally with a caption below."""
    cells = []
    for i, ref in enumerate(refs or []):
        cap = (captions[i] if captions else "") or ""
        pages = imgs.get(ref.get("id")) or []
        for j, page in enumerate(pages):
            label = cap if j == 0 else f"{cap} (p. {j + 1})"
            cells.append([_img(page), Paragraph(_esc(label), SMALL)] if label else [_img(page)])
        if not pages:
            cells.append([Paragraph(_esc(f"Anexo: {ref.get('filename', 'ficheiro')}" + (f" — {cap}" if cap else "")), SMALL)])
    if not cells:
        return []
    rows = [cells[i:i + 2] + ([""] if len(cells[i:i + 2]) == 1 else []) for i in range(0, len(cells), 2)]
    t = Table(rows, colWidths=[89 * mm, 89 * mm])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("BOTTOMPADDING", (0, 0), (-1, -1), 8)]))
    head = [Paragraph(_esc(title), ParagraphStyle("gt", parent=P, fontName="Helvetica-Bold", textColor=NAVY, keepWithNext=1))] if title else []
    return [KeepTogether(head + [t])] if len(rows) == 1 else head + [t]


def match_report(m, logs, checklist_labels, imgs=None):
    imgs = imgs or {}
    story = _header(f"Relatório de jogo · {match_label(m)}",
                    f"{m.get('escalao')} · {m.get('match_date') or 'Data por definir'} {m.get('kickoff') or ''} · "
                    f"{m.get('venue') or ''} · {m.get('competition') or ('Oficial' if m.get('official') else 'Preparação')}")
    if m.get("result_us") is not None:
        story.append(Paragraph(f"<b>Resultado (SC Corral - adversário):</b> {m['result_us']} - {m.get('result_them')}", P))
    story.append(Paragraph("Checklist de dia de jogo", H2))
    cl = m.get("checklist") or {}
    rows = [["Item", "Estado"]] + [[lbl, "OK" if cl.get(k) else "—"] for k, lbl in checklist_labels
                                   if k != "rega" or m.get("home_away") == "home"]
    story.append(_table(rows, [130 * mm, 40 * mm]))
    nc = m.get("nonconformities") or []
    story.append(Paragraph("Não conformidades", H2))
    if nc:
        story += gallery("", [it["photo"] for it in nc], imgs, [it.get("caption") or "(sem legenda)" for it in nc])
    else:
        story.append(Paragraph("Sem não conformidades registadas.", P))
    home = m.get("home_away") == "home"
    pc = m.get("phone_contact") or {}
    story.append(Paragraph("Email à equipa adversária", H2))
    if m.get("opponent_email"):
        story.append(Paragraph(f"Email: {_esc(m['opponent_email'])}", P))
    if pc.get("name") or pc.get("phone"):
        story.append(Paragraph("Contacto telefónico: " + _esc(" · ".join(x for x in [pc.get("name"), pc.get("role"), pc.get("phone")] if x)), P))
    story += gallery("Comprovativo de envio do email", m.get("email_proof"), imgs) or [Paragraph("Sem comprovativo anexado.", SMALL)]
    if m.get("received_info"):
        story.append(Paragraph("Informações recebidas do adversário", H2))
        story += gallery("", m.get("received_info"), imgs)
    story.append(Paragraph("Cores do equipamento", H2))
    us = ("SC Corral", m.get("kit") or {}, m.get("kit_photos"))
    them = (m.get("opponent") or "Adversário", m.get("kit_opponent") or {}, m.get("kit_photos_opponent"))
    for role, (name, kit, photos) in (("Equipa da casa", us if home else them), ("Equipa visitante", them if home else us)):
        story.append(Paragraph(f"<b>{role}: {_esc(name)}</b>", P))
        rows = [["", "Camisola", "Calções", "Meias"]]
        for g, lbl in (("outfield", "Jogadores de campo"), ("gk", "Guarda-redes")):
            k = kit.get(g) or {}
            rows.append([lbl, k.get("shirt", ""), k.get("shorts", ""), k.get("socks", "")])
        story.append(_table(rows))
        story.append(Paragraph(f"Coletes: {_esc(kit.get('vests') or '—')}", P))
        story += gallery(f"Fotos do equipamento · {name}", photos, imgs)
    if m.get("convocatoria"):
        story.append(Paragraph("Convocatória", H2))
        story += gallery("", m.get("convocatoria"), imgs)
    infra = m.get("infra_checks") or []
    story.append(Paragraph("Verificação das infraestruturas", H2))
    if infra:
        for r in infra:
            story.append(Paragraph(f"<b>{_esc(r.get('local') or 'Local')}</b> — {_esc(r.get('description') or '')}", P))
            story += gallery("", r.get("photos"), imgs)
    else:
        story.append(Paragraph("Sem anomalias registadas.", P))
    story.append(Paragraph("Km percorridos", H2))
    if logs:
        def km(lg):
            a, b = lg.get("km_start"), lg.get("km_end")
            return (b - a) if a is not None and b is not None else None
        rows = [["Matrícula", "Condutor", "Km partida", "Km chegada", "Km"]] + [
            [lg.get("plate", ""), lg.get("driver", ""), lg.get("km_start") if lg.get("km_start") is not None else "—",
             lg.get("km_end") if lg.get("km_end") is not None else "—",
             f"{km(lg):.0f}" if km(lg) is not None else "—"] for lg in logs]
        rows.append(["", "", "", "Total", f"{sum(km(lg) or 0 for lg in logs):.0f}"])
        story.append(_table(rows))
        for lg in logs:
            refs = [lg[k] for k in ("km_start_photo", "km_end_photo") if lg.get(k)]
            caps = [("Conta-km à partida" if k == "km_start_photo" else "Conta-km à chegada") + f" · {lg.get('plate', '')}"
                    for k in ("km_start_photo", "km_end_photo") if lg.get(k)]
            story += gallery("", refs, imgs, caps)
    else:
        story.append(Paragraph("Sem registos de km.", P))
    if m.get("video_link"):
        story.append(Paragraph(f"Vídeo: {_esc(m['video_link'])}", P))
    fb = m.get("fan_behavior") or {}
    if fb.get("us") is not None or fb.get("them") is not None or fb.get("notes"):
        labels = ["Muito fraco", "Fraco", "Insuficiente", "Razoável", "Bom", "Exemplar"]
        fmt = lambda v: f"{v}/5 · {labels[v]}" if isinstance(v, int) and 0 <= v <= 5 else "—"  # noqa: E731
        story.append(Paragraph("Comportamento dos adeptos", H2))
        story.append(_table([["Adeptos", "Avaliação"], ["SC Corral", fmt(fb.get("us"))],
                             [m.get("opponent") or "Adversário", fmt(fb.get("them"))]], [70 * mm, 100 * mm]))
        if fb.get("notes"):
            story.append(Paragraph(_esc(fb["notes"]), P))
    if m.get("matchsheet"):
        story.append(Paragraph("Ficha de jogo", H2))
        story += gallery("", m.get("matchsheet"), imgs)
    story.append(Paragraph("Observações", H2))
    story.append(Paragraph(_esc(m.get("notes") or "—").replace("\n", "<br/>"), P))
    return _build(story)


def expenses_receipt(m, expenses):
    story = _header(f"Recibo de despesas · {match_label(m)}", f"{m.get('escalao')} · {m.get('match_date') or ''}")
    rows = [["Data", "Descrição", "Categoria", "Fatura", "Valor"]] + [
        [e.get("date", ""), e.get("description", ""), e.get("category", ""), "Sim" if e.get("invoice") else "Não", eur(e.get("amount"))]
        for e in expenses]
    rows.append(["", "Total", "", "", eur(sum(e.get("amount") or 0 for e in expenses))])
    story.append(_table(rows))
    return _build(story)


def km_report(logs, title, sub):
    story = _header(title, sub)
    total = 0
    rows = [["Data", "Escalão", "Matrícula", "Deslocação", "Local", "Condutor", "Km"]]
    by_esc = {}
    for l in logs:
        km = (l["km_end"] - l["km_start"]) if l.get("km_start") is not None and l.get("km_end") is not None and l["km_end"] >= l["km_start"] else 0
        total += km
        by_esc[l.get("escalao")] = by_esc.get(l.get("escalao"), 0) + km
        rows.append([(l.get("created_at") or "")[:16].replace("T", " "), l.get("escalao", ""), l.get("plate", ""),
                     l.get("trip_label", ""), l.get("location", ""), l.get("driver", ""), f"{km:.0f}"])
    story.append(_table(rows))
    story.append(Paragraph("Resumo por escalão", H2))
    story.append(_table([["Escalão", "Km"]] + [[k, f"{v:.0f}"] for k, v in sorted(by_esc.items())] + [["Total", f"{total:.0f}"]]))
    return _build(story)
