#!/usr/bin/env python3
"""Build a draw.io file, SVG and HTML from one JSON spec, with official icons.

usage: build.py spec.json outdir   (writes <name>.drawio, <name>.svg, <name>.html)
Icons come from ../icons (see references/icons.md). Coordinates are shared by
the .drawio and .svg outputs, so what you preview is what draw.io opens.
"""
import base64, html, json, math, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = os.path.join(HERE, "..", "icons")
ORANGE, BLUE, INK = "#F6821F", "#007CBD", "#232F3E"
T = 56  # tile size
CROP = {"takumi-guard": (0, 24, 126, 128)}  # icon mark inside the wordmark svg
SIDES = {"r": (1, .5), "l": (0, .5), "t": (.5, 0), "b": (.5, 1)}


def tile_svg(icon, color):
    """Return (svg_text, data_uri) of one 56x56 tile for the icon."""
    png = os.path.join(ICONS, icon + ".png")
    if os.path.exists(png):
        b = base64.b64encode(open(png, "rb").read()).decode()
        s = f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 {T} {T}"><image href="data:image/png;base64,{b}" width="{T}" height="{T}"/></svg>'
        return s
    raw = open(os.path.join(ICONS, icon + ".svg")).read()
    m = re.search(r"<svg([^>]*)>(.*)</svg>", raw, re.S)
    attrs, body = m.group(1), m.group(2)
    vb = re.search(r'viewBox="([\d.\s-]+)"', attrs)
    x0, y0, w, h = [float(v) for v in vb.group(1).split()]
    if icon in CROP:  # show only the square mark of a wordmark file
        x0, y0, w, h = CROP[icon]
    brand = icon in ("github", "cloudflare-logo", "takumi-guard")
    size = T - 8 if brand else 34
    s = size / max(w, h)
    ox, oy = (T - w * s) / 2 - x0 * s, (T - h * s) / 2 - y0 * s
    bg = "" if brand else f'<rect width="{T}" height="{T}" rx="4" fill="{color}"/>'
    fill = "" if brand else ' fill="#fff"'
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {T} {T}">{bg}<g transform="translate({ox:.2f},{oy:.2f}) scale({s:.4f})"{fill}>{body}</g></svg>'


def uri(svg):
    return "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()


def esc(s):
    return html.escape(s, quote=True)


def path_points(e, nodes):
    a, b = nodes[e["from"]], nodes[e["to"]]
    fx, fy = SIDES[e.get("fromSide", "r")]
    tx, ty = SIDES[e.get("toSide", "l")]
    fx, fy = e.get("fromAt", [fx, fy])
    tx, ty = e.get("toAt", [tx, ty])
    pts = [(a["x"] + fx * T, a["y"] + fy * T)]
    pts += [tuple(p) for p in e.get("via", [])]
    pts.append((b["x"] + tx * T, b["y"] + ty * T))
    return pts, (fx, fy, tx, ty)


def mid_of(pts):
    """Point at half the path length, plus whether that segment is horizontal."""
    segs = [(pts[i], pts[i + 1]) for i in range(len(pts) - 1)]
    total = sum(math.dist(*s) for s in segs)
    acc = 0
    for p, q in segs:
        d = math.dist(p, q)
        if acc + d >= total / 2:
            t = (total / 2 - acc) / d if d else 0
            return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t), abs(q[0] - p[0]) >= abs(q[1] - p[1])
        acc += d
    return pts[0], True


def build(spec):
    W, H = spec["width"], spec["height"]
    nodes = {n["id"]: n for n in spec["nodes"]}
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" font-family="Helvetica, Arial, sans-serif" role="img" aria-label="{esc(spec["title"])}">',
           '<defs><marker id="a" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" fill="#545B64"/></marker>'
           '<marker id="as" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M10 0L0 5L10 10z" fill="#545B64"/></marker></defs>',
           f'<rect width="{W}" height="{H}" fill="#fff"/>',
           f'<text x="30" y="46" font-size="30" font-weight="700" fill="{INK}">{esc(spec["title"])}</text>',
           f'<text x="30" y="74" font-size="16" fill="#545B64">{esc(spec.get("subtitle", ""))}</text>',
           f'<rect x="30" y="86" width="{W-60}" height="3" fill="#FF9900"/>']
    cells, cid = [], [1]

    def nid():
        cid[0] += 1
        return f"c{cid[0]}"

    def cell(value, style, x, y, w, h, **kw):
        i = kw.get("id") or nid()
        cells.append(f'<mxCell id="{i}" value="{esc(value)}" style="{style}" vertex="1" parent="1"><mxGeometry x="{x}" y="{y}" width="{w}" height="{h}" as="geometry"/></mxCell>')
        return i

    cell(spec["title"], f"text;html=1;align=left;verticalAlign=middle;fontSize=30;fontStyle=1;fontFamily=Helvetica;fontColor={INK};strokeColor=none;fillColor=none;", 30, 18, W - 60, 36)
    cell(spec.get("subtitle", ""), "text;html=1;align=left;verticalAlign=middle;fontSize=16;fontFamily=Helvetica;fontColor=#545B64;strokeColor=none;fillColor=none;", 30, 56, W - 60, 24)
    cell("", "rounded=0;fillColor=#FF9900;strokeColor=none;", 30, 86, W - 60, 3)

    for g in spec.get("groups", []):
        col = g.get("color", "#7D8998")
        dash = g.get("dashed", False)
        fill = g.get("fill", "none")
        da = ' stroke-dasharray="6 4"' if dash else ""
        svg.append(f'<rect x="{g["x"]}" y="{g["y"]}" width="{g["w"]}" height="{g["h"]}" fill="{fill}" stroke="{col}" stroke-width="1.5"{da}/>')
        lx = g["x"] + (36 if g.get("logo") else 12)
        if g.get("logo"):
            svg.append(f'<image href="{uri(tile_svg("cloudflare-logo", ORANGE))}" x="{g["x"]+4}" y="{g["y"]+4}" width="28" height="28"/>')
        svg.append(f'<text x="{lx}" y="{g["y"]+22}" font-size="14" font-weight="700" fill="{col}">{esc(g["label"])}</text>')
        st = f"rounded=0;fillColor={fill};strokeColor={col};dashed={int(dash)};verticalAlign=top;align=left;spacingLeft={36 if g.get('logo') else 10};fontStyle=1;fontSize=14;fontFamily=Helvetica;fontColor={col};html=1;whiteSpace=wrap;container=0;"
        cell(g["label"], st, g["x"], g["y"], g["w"], g["h"])
        if g.get("logo"):
            cell("", f"shape=image;imageAspect=1;image={uri(tile_svg('cloudflare-logo', ORANGE))[:-0 or None].replace(';base64', '')};", g["x"] + 4, g["y"] + 4, 28, 28)

    for n in spec["nodes"]:
        color = n.get("color", ORANGE)
        s = tile_svg(n["icon"], color)
        n["_c"] = nid()
        svg.append(f'<image href="{uri(s)}" x="{n["x"]}" y="{n["y"]}" width="{T}" height="{T}"/>')
        svg.append(f'<text x="{n["x"]+T/2}" y="{n["y"]+T+16}" font-size="12" font-weight="700" text-anchor="middle" fill="{INK}">{esc(n["label"])}</text>')
        for i, line in enumerate(n.get("sub", [])):
            svg.append(f'<text x="{n["x"]+T/2}" y="{n["y"]+T+31+14*i}" font-size="10.5" text-anchor="middle" fill="#545B64">{esc(line)}</text>')
        sub = "".join(f"<div><i>{esc(l)}</i></div>" for l in n.get("sub", []))
        cells.append(f'<mxCell id="{n["_c"]}" value="{esc("<b>"+esc(n["label"])+"</b>"+sub)}" style="shape=image;imageAspect=0;aspect=fixed;image={uri(s).replace(";base64", "")};verticalLabelPosition=bottom;verticalAlign=top;html=1;fontSize=11;fontFamily=Helvetica;fontColor={INK};labelBackgroundColor=none;" vertex="1" parent="1"><mxGeometry x="{n["x"]}" y="{n["y"]}" width="{T}" height="{T}" as="geometry"/></mxCell>')

    badges = []
    for e in spec.get("edges", []):
        pts, (fx, fy, tx, ty) = path_points(e, nodes)
        dash = e.get("dashed", False)
        col = "#545B64"
        da = ' stroke-dasharray="6 4"' if dash else ""
        ms = ' marker-start="url(#as)"' if e.get("both") else ""
        svg.append(f'<polyline points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in pts)}" fill="none" stroke="{col}" stroke-width="1.6"{da} marker-end="url(#a)"{ms}/>')
        (mx, my), horiz = mid_of(pts)
        if e.get("label"):
            w = len(e["label"].encode("utf-8")) * 3.4 + 14 if re.search(r"[^\x00-\x7f]", e["label"]) else len(e["label"]) * 6.2 + 12
            ly = my - 12 if horiz else my
            lx = mx if horiz else mx + w / 2 + 6
            svg.append(f'<rect x="{lx-w/2:.1f}" y="{ly-8:.1f}" width="{w:.1f}" height="16" fill="#fff"/><text x="{lx:.1f}" y="{ly+4:.1f}" font-size="11" text-anchor="middle" fill="{INK}">{esc(e["label"])}</text>')
        if e.get("step"):
            sx, sy = pts[0]
            dx = {"r": 22, "l": -22, "t": 0, "b": 0}[e.get("fromSide", "r")]
            dy = {"t": -22, "b": 22, "r": -18, "l": -18}[e.get("fromSide", "r")]
            bx, by = e.get("badgeAt", [sx + dx, sy + dy])
            badges.append((e["step"], bx, by))
        pa = "".join(f'<mxPoint x="{x}" y="{y}"/>' for x, y in pts[1:-1])
        arr = f'<Array as="points">{pa}</Array>' if pa else ""
        sty = f"edgeStyle=orthogonalEdgeStyle;rounded=0;html=1;endArrow=block;endFill=1;strokeColor={col};strokeWidth=1.6;fontFamily=Helvetica;fontSize=11;labelBackgroundColor=default;exitX={fx};exitY={fy};entryX={tx};entryY={ty};exitPerimeter=0;entryPerimeter=0;"
        if dash: sty += "dashed=1;"
        if e.get("both"): sty += "startArrow=block;startFill=1;"
        cells.append(f'<mxCell id="{nid()}" value="{esc(e.get("label", ""))}" style="{sty}" edge="1" parent="1" source="{nodes[e["from"]]["_c"]}" target="{nodes[e["to"]]["_c"]}"><mxGeometry relative="1" as="geometry">{arr}</mxGeometry></mxCell>')

    for step, bx, by in badges:
        svg.append(f'<rect x="{bx-14}" y="{by-14}" width="28" height="28" rx="4" fill="{BLUE}" stroke="#fff" stroke-width="2"/><text x="{bx}" y="{by+6}" font-size="16" font-weight="700" text-anchor="middle" fill="#fff">{step}</text>')
        cell(str(step), f"rounded=1;fillColor={BLUE};strokeColor=#ffffff;strokeWidth=2;fontColor=#ffffff;fontStyle=1;fontSize=16;fontFamily=Helvetica;html=1;", bx - 14, by - 14, 28, 28)

    L = spec.get("legend")
    if L:
        lx, ly, lw = L["x"], 100, W - L["x"] - 30
        lh = L.get("h", H - 130)
        svg.append(f'<rect x="{lx}" y="{ly}" width="{lw}" height="{lh}" fill="#EDF3FF" stroke="#C6D4EE"/>')
        cell("", "rounded=0;fillColor=#EDF3FF;strokeColor=#C6D4EE;", lx, ly, lw, lh)
        for i, (step, text) in enumerate(L["steps"]):
            y = ly + 24 + i * 56
            svg.append(f'<rect x="{lx+14}" y="{y}" width="30" height="30" rx="4" fill="{BLUE}"/><text x="{lx+29}" y="{y+21}" font-size="16" font-weight="700" text-anchor="middle" fill="#fff">{step}</text>')
            title, _, desc = text.partition("|")
            svg.append(f'<text x="{lx+56}" y="{y+13}" font-size="13" font-weight="700" fill="{INK}">{esc(title)}</text><text x="{lx+56}" y="{y+30}" font-size="11" fill="#545B64">{esc(desc)}</text>')
            cell(str(step), f"rounded=1;fillColor={BLUE};strokeColor=#ffffff;fontColor=#ffffff;fontStyle=1;fontSize=16;fontFamily=Helvetica;html=1;", lx + 14, y, 30, 30)
            cell(f"<b>{esc(title)}</b><br>{esc(desc)}", f"text;html=1;align=left;verticalAlign=top;fontSize=11;fontFamily=Helvetica;fontColor={INK};strokeColor=none;fillColor=none;whiteSpace=wrap;", lx + 54, y - 2, lw - 64, 44)
        ky = ly + lh - 56
        svg.append(f'<line x1="{lx+14}" y1="{ky}" x2="{lx+64}" y2="{ky}" stroke="#545B64" stroke-width="1.6" marker-end="url(#a)"/><text x="{lx+74}" y="{ky+4}" font-size="11" fill="{INK}">{esc(L.get("solid","実線"))}</text>')
        svg.append(f'<line x1="{lx+14}" y1="{ky+24}" x2="{lx+64}" y2="{ky+24}" stroke="#545B64" stroke-width="1.6" stroke-dasharray="6 4" marker-end="url(#a)"/><text x="{lx+74}" y="{ky+28}" font-size="11" fill="{INK}">{esc(L.get("dashed","点線"))}</text>')

    svg.append("</svg>")
    drawio = f'<mxfile host="app.diagrams.net"><diagram name="{esc(spec["title"])}"><mxGraphModel dx="{W}" dy="{H}" grid="0" gridSize="10" guides="1" page="1" pageScale="1" pageWidth="{W}" pageHeight="{H}" math="0" shadow="0"><root><mxCell id="0"/><mxCell id="1" parent="0"/>' + "".join(cells) + "</root></mxGraphModel></diagram></mxfile>"
    return "\n".join(svg), drawio


if __name__ == "__main__":
    spec = json.load(open(sys.argv[1]))
    out = sys.argv[2]
    os.makedirs(out, exist_ok=True)
    name = spec.get("name", "architecture")
    svg, drawio = build(spec)
    open(f"{out}/{name}.svg", "w").write(svg)
    open(f"{out}/{name}.drawio", "w").write(drawio)
    open(f"{out}/{name}.html", "w").write(f'<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><title>{esc(spec["title"])}</title><style>body{{margin:16px}}svg{{max-width:100%;height:auto}}</style></head><body>{svg}</body></html>')
    print("wrote", name + ".drawio/.svg/.html in", out)
