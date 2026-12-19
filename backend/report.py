from pathlib import Path

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Flowable, KeepTogether, Paragraph, Spacer, Table, TableStyle

from pdfs import CLUB, GOLD, NAVY, P, _build, _esc, _img, _jpeg, _table, gallery, match_label


def nc_photos(it: dict) -> list:
    return it.get("photos") or ([it["photo"]] if it.get("photo") else [])

PRE = colors.HexColor("#1d4ed8")
JOGO = colors.HexColor("#15803d")
POS = colors.HexColor("#b45309")
LINE = colors.HexColor("#e2e8f0")
MUTED = colors.HexColor("#64748b")
LOGO = Path(__file__).parent / "assets" / "logo-club.jpg"
FAN_LABELS = ["Muito fraco", "Fraco", "Insuficiente", "Razoável", "Bom", "Exemplar"]
FAN_COLORS = ["#dc2626", "#f97316", "#f59e0b", "#eab308", "#84cc16", "#16a34a"]


class Mark(Flowable):
    """Drawn tick (done) or empty circle (not done); avoids font glyph issues."""

    def __init__(self, ok, size=9):
        super().__init__()
        self.ok, self.size = ok, size
        self.width = self.height = size

    def draw(self):
        c, s = self.canv, self.size
        if self.ok:
            c.setFillColor(JOGO)
            c.circle(s / 2, s / 2, s / 2, fill=1, stroke=0)
            c.setStrokeColor(colors.white)
            c.setLineWidth(1.4)
            p = c.beginPath()
            p.moveTo(s * 0.25, s * 0.52)
            p.lineTo(s * 0.43, s * 0.32)
            p.lineTo(s * 0.76, s * 0.7)
            c.drawPath(p, stroke=1, fill=0)
        else:
            c.setStrokeColor(colors.HexColor("#cbd5e1"))
            c.setLineWidth(1)
            c.circle(s / 2, s / 2, s / 2 - 0.5, fill=0, stroke=1)


class Dots(Flowable):
    def __init__(self, value, size=11, gap=4):
        super().__init__()
        self.value, self.size, self.gap = value, size, gap
        self.width, self.height = 6 * size + 5 * gap, size

    def draw(self):
        c, s = self.canv, self.size
        for i in range(6):
            c.setFillColor(colors.HexColor(FAN_COLORS[self.value] if i <= self.value else "#e2e8f0"))
            c.circle(i * (s + self.gap) + s / 2, s / 2, s / 2, fill=1, stroke=0)


def _marked(ok, flow):
    t = Table([[Mark(ok), flow]], colWidths=[5 * mm, None])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("LEFTPADDING", (0, 0), (-1, -1), 0),
                           ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)]))
    return t


def _style(**kw):
    return ParagraphStyle(f"s{id(kw)}", parent=P, **kw)


def _logo(page, size):
    return _img(page, size, size) if page else Paragraph("", P)


def _scoreboard(m, imgs, home, opp):
    club = _jpeg(PILImage.open(LOGO)) if LOGO.exists() else None
    opp_logo = (imgs.get((m.get("opponent_logo") or {}).get("id")) or [None])[0]
    left, right = ((club, "SC Corral"), (opp_logo, opp)) if home else ((opp_logo, opp), (club, "SC Corral"))
    has_score = m.get("result_us") is not None and m.get("result_them") is not None
    if has_score:
        a, b = (m["result_us"], m["result_them"]) if home else (m["result_them"], m["result_us"])
        mid = f"{a}  -  {b}"
    else:
        mid = "VS"
    name = _style(fontName="Helvetica-Bold", fontSize=12, leading=14, textColor=colors.white, alignment=1)
    score = _style(fontName="Helvetica-Bold", fontSize=30 if has_score else 20, leading=34, textColor=GOLD, alignment=1)
    lab = _style(fontSize=7.5, textColor=colors.HexColor("#cbd5e1"), alignment=1)
    title = m.get("competition") or ("Jogo oficial" if m.get("official") else "Jogo de preparação")
    t = Table([
        [Paragraph(f"{_esc(CLUB.upper())} · RELATÓRIO DE JOGO",
                   _style(fontSize=7.5, textColor=GOLD, fontName="Helvetica-Bold", alignment=1)), "", ""],
        [_logo(left[0], 22 * mm), Paragraph(mid, score), _logo(right[0], 22 * mm)],
        [Paragraph(_esc(left[1]), name), Paragraph("RESULTADO FINAL" if has_score else "", lab), Paragraph(_esc(right[1]), name)],
        [Paragraph(_esc(title), lab), "", ""],
    ], colWidths=[62 * mm, 54 * mm, 62 * mm])
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), NAVY), ("SPAN", (0, 0), (-1, 0)), ("SPAN", (0, 3), (-1, 3)),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, 0), 10), ("BOTTOMPADDING", (0, 3), (-1, 3), 10),
        ("LINEBELOW", (0, 3), (-1, 3), 3, GOLD), ("ROUNDEDCORNERS", [8, 8, 8, 8]),
    ]))
    date = m.get("match_date") or ""
    if len(date) == 10:
        date = f"{date[8:10]}/{date[5:7]}/{date[0:4]}"
    chips = _kv_grid([("Escalão", m.get("escalao")), ("Data", date or "Por definir"), ("Hora", m.get("kickoff")),
                      ("Local", m.get("venue")), ("Casa / Fora", "Casa" if home else "Fora"), ("Época", m.get("season"))], cols=3)
    return [t, Spacer(1, 6), chips, Spacer(1, 4)]


def _banner(text, color):
    t = Table([[Paragraph(text.upper(), _style(fontName="Helvetica-Bold", fontSize=12, leading=15, textColor=colors.white))]],
              colWidths=[178 * mm])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), color), ("LEFTPADDING", (0, 0), (-1, -1), 10),
                           ("TOPPADDING", (0, 0), (-1, -1), 6), ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                           ("ROUNDEDCORNERS", [6, 6, 6, 6])]))
    t.keepWithNext = True
    return KeepTogether([Spacer(1, 12), t])


def _sub(text, color):
    t = Table([["", Paragraph(_esc(text), _style(fontName="Helvetica-Bold", fontSize=10.5, textColor=NAVY))]],
              colWidths=[1.6 * mm, 176.4 * mm])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (0, 0), color), ("LEFTPADDING", (1, 0), (1, 0), 6),
                           ("TOPPADDING", (0, 0), (-1, -1), 2), ("BOTTOMPADDING", (0, 0), (-1, -1), 2)]))
    t.keepWithNext = True
    return [Spacer(1, 8), t, Spacer(1, 4)]


def _kv_grid(pairs, cols=2):
    lab = _style(fontSize=7, leading=9, textColor=MUTED, fontName="Helvetica-Bold")
    val = _style(fontSize=9.5, leading=12, textColor=NAVY)
    cells = [[Paragraph(_esc(k).upper(), lab), Paragraph(_esc(v) if v else "—", val)] for k, v in pairs]
    while len(cells) % cols:
        cells.append("")
    w = 178 * mm / cols
    t = Table([cells[i:i + cols] for i in range(0, len(cells), cols)], colWidths=[w] * cols)
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f8fafc")),
                           ("INNERGRID", (0, 0), (-1, -1), 1, colors.white), ("BOX", (0, 0), (-1, -1), 0.5, LINE),
                           ("VALIGN", (0, 0), (-1, -1), "TOP"), ("TOPPADDING", (0, 0), (-1, -1), 5),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 5), ("ROUNDEDCORNERS", [5, 5, 5, 5])]))
    return t


def _checklist(items):
    cells = [_marked(ok, Paragraph(_esc(lbl), _style(textColor=NAVY if ok else MUTED))) for lbl, ok in items]
    if len(cells) % 2:
        cells.append("")
    t = Table([cells[i:i + 2] for i in range(0, len(cells), 2)], colWidths=[89 * mm, 89 * mm])
    t.setStyle(TableStyle([("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor("#f0fdf4")]),
                           ("BOX", (0, 0), (-1, -1), 0.5, LINE), ("TOPPADDING", (0, 0), (-1, -1), 4),
                           ("BOTTOMPADDING", (0, 0), (-1, -1), 4), ("ROUNDEDCORNERS", [5, 5, 5, 5])]))
    return t


def _card_title(role, name):
    return Paragraph(f"<font color='#b45309' size='7'><b>{role.upper()}</b></font><br/><b>{_esc(name)}</b>", P)


def _pair(a, b):
    t = Table([[a, b]], colWidths=[89 * mm, 89 * mm])
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"), ("LEFTPADDING", (0, 0), (-1, -1), 0)]))
    return t


def _kit_card(role, name, kit):
    sm = _style(fontSize=8, leading=10)
    rows = [["", "Camisola", "Calções", "Meias"]]
    for g, lbl in (("outfield", "Campo"), ("gk", "Guarda-redes")):
        k = kit.get(g) or {}
        rows.append([lbl, k.get("shirt") or "—", k.get("shorts") or "—", k.get("socks") or "—"])
    rows.append(["Coletes", kit.get("vests") or "—", "", ""])
    data = [[_card_title(role, name), "", "", ""]] + [[Paragraph(_esc(c), sm) for c in r] for r in rows]
    t = Table(data, colWidths=[24 * mm, 20 * mm, 20 * mm, 20 * mm])
    t.setStyle(TableStyle([("SPAN", (0, 0), (-1, 0)), ("SPAN", (1, 4), (-1, 4)),
                           ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#eff6ff")),
                           ("LINEBELOW", (0, 1), (-1, -2), 0.3, LINE), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                           ("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("ROUNDEDCORNERS", [5, 5, 5, 5])]))
    return t


def _fan_card(role, name, v):
    if isinstance(v, int) and 0 <= v <= 5:
        body = [Dots(v), Spacer(1, 4), Paragraph(f"<b>{v}/5 · {FAN_LABELS[v]}</b>", P)]
    else:
        body = [Paragraph("<font color='#64748b'>Sem avaliação</font>", P)]
    t = Table([[_card_title(role, name)], [body]], colWidths=[85 * mm])
    t.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, LINE), ("BACKGROUND", (0, 1), (-1, 1), colors.HexColor("#fffbeb")),
                           ("ROUNDEDCORNERS", [5, 5, 5, 5])]))
    return t


def _empty(text, ok=False):
    p = Paragraph(_esc(text), _style(textColor=MUTED))
    return _marked(True, p) if ok else p


def _note_box(text):
    t = Table([[Paragraph(_esc(text or "Sem observações.").replace("\n", "<br/>"), P)]], colWidths=[178 * mm])
    t.setStyle(TableStyle([("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#fffbeb")), ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                           ("TOPPADDING", (0, 0), (-1, -1), 8), ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                           ("LEFTPADDING", (0, 0), (-1, -1), 8), ("ROUNDEDCORNERS", [5, 5, 5, 5])]))
    return t


def _km(lg):
    a, b = lg.get("km_start"), lg.get("km_end")
    return (b - a) if a is not None and b is not None else None


def match_report(m, logs, checklist_labels, imgs=None):
    imgs = imgs or {}
    home = m.get("home_away") == "home"
    opp = m.get("opponent") or "Adversário"
    us = ("SC Corral", m.get("kit") or {}, m.get("kit_photos"))
    them = (opp, m.get("kit_opponent") or {}, m.get("kit_photos_opponent"))
    sides = (("Equipa da casa", us if home else them), ("Equipa visitante", them if home else us))
    story = _scoreboard(m, imgs, home, opp)

    story.append(_banner("Pré-jogo", PRE))
    pc = m.get("phone_contact") or {}
    info = [("Email do adversário", m.get("opponent_email")),
            ("Contacto telefónico", " · ".join(x for x in [pc.get("name"), pc.get("role"), pc.get("phone")] if x)),
            ("Morada do clube", m.get("opponent_address"))]
    if not home:
        info.append(("Localização do campo", m.get("venue_address") or m.get("venue")))
    story += _sub("Contactos e comunicação", PRE)
    story.append(_kv_grid(info))
    story += _sub("Comprovativo de envio do email", PRE)
    story += gallery("", m.get("email_proof"), imgs) or [_empty("Sem comprovativo anexado.")]
    if m.get("received_info"):
        story += _sub("Informações recebidas do adversário", PRE)
        story += gallery("", m.get("received_info"), imgs)
    story += _sub("Cores do equipamento", PRE)
    story.append(_pair(*[_kit_card(role, name, kit) for role, (name, kit, _p) in sides]))
    for _role, (name, _kit, photos) in sides:
        story += gallery(f"Fotos do equipamento · {name}", photos, imgs)
    if m.get("convocatoria"):
        story += _sub("Convocatória", PRE)
        story += gallery("", m.get("convocatoria"), imgs)

    story.append(_banner("Jogo", JOGO))
    cl = m.get("checklist") or {}
    items = [(lbl, bool(cl.get(k))) for k, lbl in checklist_labels if k != "rega" or home]
    done = sum(1 for _, v in items if v)
    pct = round(100 * done / len(items)) if items else 0
    story += _sub(f"Checklist de dia de jogo · {done}/{len(items)} ({pct}%)", JOGO)
    story.append(_checklist(items))
    nc = m.get("nonconformities") or []
    story += _sub(f"Não conformidades · {len(nc)}", JOGO)
    if nc:
        refs, caps = [], []
        for it in nc:
            ps = nc_photos(it)
            cap = it.get("caption") or "(sem legenda)"
            refs += ps
            caps += [cap if len(ps) == 1 else f"{cap} ({i}/{len(ps)})" for i in range(1, len(ps) + 1)]
        story += gallery("", refs, imgs, caps)
    else:
        story.append(_empty("Sem não conformidades registadas.", ok=True))
    infra = m.get("infra_checks") or []
    story += _sub("Verificação das infraestruturas", JOGO)
    if infra:
        for r in infra:
            story.append(Paragraph(f"<b>{_esc(r.get('local') or 'Local')}</b> — {_esc(r.get('description') or '')}", P))
            story += gallery("", r.get("photos"), imgs)
    else:
        story.append(_empty("Sem anomalias registadas.", ok=True))
    story += _sub("Km percorridos", JOGO)
    if logs:
        rows = [["Matrícula", "Condutor", "Km partida", "Km chegada", "Km"]] + [
            [lg.get("plate", ""), lg.get("driver", ""), lg.get("km_start") if lg.get("km_start") is not None else "—",
             lg.get("km_end") if lg.get("km_end") is not None else "—",
             f"{_km(lg):.0f}" if _km(lg) is not None else "—"] for lg in logs]
        rows.append(["", "", "", "Total", f"{sum(_km(lg) or 0 for lg in logs):.0f} km"])
        story.append(_table(rows, color=JOGO, total=True))
        for lg in logs:
            keys = [k for k in ("km_start_photo", "km_end_photo") if lg.get(k)]
            caps = [("Conta-km à partida" if k == "km_start_photo" else "Conta-km à chegada") + f" · {lg.get('plate', '')}"
                    for k in keys]
            story += gallery("", [lg[k] for k in keys], imgs, caps)
    else:
        story.append(_empty("Sem registos de km."))

    story.append(_banner("Pós-jogo", POS))
    if m.get("video_link"):
        story += _sub("Vídeo do jogo", POS)
        link = _esc(m["video_link"])
        story.append(Paragraph(f'<link href="{link}" color="#1d4ed8"><u>{link}</u></link>', P))
    fb = m.get("fan_behavior") or {}
    story += _sub("Comportamento dos adeptos", POS)
    story.append(_pair(*[_fan_card(role, name, fb.get("us" if name == "SC Corral" else "them"))
                         for role, (name, _k, _p) in sides]))
    if fb.get("notes"):
        story.append(Spacer(1, 4))
        story.append(Paragraph(f"<i>{_esc(fb['notes'])}</i>", P))
    if m.get("matchsheet"):
        story += _sub("Ficha de jogo", POS)
        story += gallery("", m.get("matchsheet"), imgs)
    story += _sub("Observações", POS)
    story.append(_note_box(m.get("notes")))
    return _build(story, f"Relatório de jogo · {match_label(m)} · {m.get('escalao') or ''}")
