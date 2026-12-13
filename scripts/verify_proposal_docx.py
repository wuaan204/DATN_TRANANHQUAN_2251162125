"""Read-back + alignment checks for docs/DeCuong_DATN_v2.docx (no writes)."""

import sys
import zipfile
from pathlib import Path

import docx
from docx.oxml.ns import qn

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parents[1]
OLD = ROOT / "docs" / "DeCuong_DATN.docx"
NEW = ROOT / "docs" / "DeCuong_DATN_v2.docx"

old = docx.Document(str(OLD))
new = docx.Document(str(NEW))

print("== FILE ==")
for p in (OLD, NEW):
    print("  %-28s %7d bytes  mtime=%s" % (p.name, p.stat().st_size, p.stat().st_mtime_ns))

print("\n== ZIP INTEGRITY ==")
with zipfile.ZipFile(NEW) as z:
    print("  testzip():", z.testzip(), "| entries:", len(z.namelist()))

print("\n== PAGE SETUP (v2) ==")
s = new.sections[0]
print("  page w/h:", s.page_width, s.page_height,
      "| margins L/R/T/B:", s.left_margin, s.right_margin, s.top_margin, s.bottom_margin)
print("  titlePg:", new.element.body.find(qn("w:sectPr")).find(qn("w:titlePg")) is not None,
      "| header linked:", s.first_page_header.is_linked_to_previous)

print("\n== HEADER TABLE / LOGO (v2) ==")
print("  tables:", len(new.tables), "| inline shapes:", len(new.inline_shapes))
for t in new.tables:
    for cell in t.rows[0].cells:
        print("   cell:", [p.text for p in cell.paragraphs if p.text.strip()])
print("  logo extent:", [(sh.width, sh.height) for sh in new.inline_shapes])

print("\n== METADATA PARAGRAPHS 0..7 vs ORIGINAL ==")
same = True
for i in range(8):
    a, b = old.paragraphs[i].text, new.paragraphs[i].text
    same = same and (a == b)
    print("  [%d] %s | %r" % (i, "SAME" if a == b else "DIFF", b))
print("  all metadata identical:", same)


def is_heading(p):
    return (p.text.strip() and p.runs and all(r.bold for r in p.runs)
            and p._p.find(qn("w:pPr")).find(qn("w:numPr")) is None)


def sections(doc):
    out = {}
    current = None
    for p in doc.paragraphs:
        if is_heading(p):
            current = p.text.strip()
            out[current] = []
        elif current is not None and p.text.strip():
            out[current].append(p.text.strip())
    return out


old_sec, new_sec = sections(old), sections(new)

print("\n== SECTION-BY-SECTION DIFF ==")
for heading, body_old in old_sec.items():
    if heading not in new_sec:
        print("\n  ## %s\n     section missing in v2!" % heading)
        continue
    body_new = new_sec[heading]
    removed = [x for x in body_old if x not in body_new]
    added = [x for x in body_new if x not in body_old]
    print("\n  ## %s" % heading)
    print("     paragraphs: %d -> %d (removed %d, added %d)"
          % (len(body_old), len(body_new), len(removed), len(added)))
    for r in removed[:4]:
        print("     - removed: %s" % r[:120])
    if len(removed) > 4:
        print("     - ... %d more removed (all rewritten)" % (len(removed) - 4))

print("\n  NEW sections (not in original):")
for heading in new_sec:
    if heading not in old_sec:
        print("   + %s (%d paragraphs)" % (heading, len(new_sec[heading])))

print("\n== LIST NUMBERING (v2) ==")
for i, p in enumerate(new.paragraphs):
    ppr = p._p.find(qn("w:pPr"))
    numpr = ppr.find(qn("w:numPr")) if ppr is not None else None
    if numpr is not None:
        nid = numpr.find(qn("w:numId")).get(qn("w:val"))
        ind = ppr.find(qn("w:ind"))
        print("  [%02d] numId=%s ind=%s | %s"
              % (i, nid, ind.attrib if ind is not None else None, p.text[:70]))

print("\n== FORBIDDEN PHRASES (must be 0) ==")
full = "\n".join(p.text for p in new.paragraphs).lower()
for phrase in ["hình ảnh tiến độ", "không cần tạo tài khoản", "không trực tiếp sử dụng",
               "khách hàng không sử dụng", "2–3 tuần", "2-3 tuần", "7–10 ngày"]:
    print("  %-32s %d" % (phrase, full.count(phrase)))

print("\n== REQUIRED PHRASES (must be > 0) ==")
for phrase in ["rbac", "rolesguard", "@roles('pt' | 'client')", "jwt", "cấp tự động",
               "bị khóa", "chặn", "duyệt hoặc từ chối", "đã có lịch", "mô phỏng",
               "g2", "tuần 12", "cửa g3", "7 ngày", "cách ly dữ liệu"]:
    print("  %-32s %d" % (phrase, full.count(phrase)))

print("\n== PARAGRAPH COUNT / TYPOGRAPHY ==")
sizes = set()
bold_runs = 0
for p in new.paragraphs:
    for r in p.runs:
        for sz in r._r.findall(qn("w:rPr") + "/" + qn("w:sz")):
            sizes.add(sz.get(qn("w:val")))
        if r.bold:
            bold_runs += 1
print("  paragraphs:", len(new.paragraphs), "| run sizes (half-points):", sorted(sizes),
      "| bold runs:", bold_runs)
