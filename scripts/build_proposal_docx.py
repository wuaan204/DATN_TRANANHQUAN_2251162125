"""Build docs/DeCuong_DATN_v2.docx from docs/proposal.md.

The original docs/DeCuong_DATN.docx is never modified. A copy keeps:
  - the Thuyloi University header table (logo + university/faculty lines),
  - section margins, page size, first-page header/footer references,
  - the 13pt / justified typography, numbered + bullet list indents,
  - the metadata block (title, student, class, ID, phone, email, advisor).

Only the body paragraphs after the metadata block are replaced with the
content parsed from docs/proposal.md (single source of truth).
"""

import copy
import re
import shutil
from pathlib import Path

import docx
from docx.oxml import OxmlElement
from docx.oxml.ns import qn

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "docs" / "DeCuong_DATN.docx"
DST = ROOT / "docs" / "DeCuong_DATN_v2.docx"
MD = ROOT / "docs" / "proposal.md"

SZ = "26"  # half-points -> 13pt, matches the original body text
NUM_ID_DECIMAL_FIRST = 22  # existing decimal list definition (starts at 1)
NUM_ID_BULLET = 9         # existing bullet list definition
DECIMAL_ABSTRACT_ID = 16  # abstractNum behind numId 22


# --------------------------------------------------------------------------
# Markdown parsing
# --------------------------------------------------------------------------
def parse_markdown(text: str):
    """Return [(kind, payload)] from the first '## ' heading onwards."""
    lines = text.replace("\r\n", "\n").split("\n")
    start = next(i for i, line in enumerate(lines) if line.startswith("## "))

    items = []
    current_list = None
    for raw in lines[start:]:
        line = raw.rstrip()
        stripped = line.strip()

        if not stripped:
            continue
        if stripped.startswith("#### "):
            items.append(("h3", stripped[5:].strip()))
            current_list = None
        elif stripped.startswith("### "):
            items.append(("h2", stripped[4:].strip()))
            current_list = None
        elif stripped.startswith("## "):
            items.append(("h1", stripped[3:].strip()))
            current_list = None
        elif stripped.startswith("- "):
            items.append(("bullet", stripped[2:].strip()))
            current_list = None
        else:
            match = re.match(r"^(\d+)\.\s+(.*)$", stripped)
            if match:
                items.append(("num", match.group(2).strip()))
            else:
                items.append(("body", stripped))
                current_list = None

    # Assign one dedicated decimal numId per numbered block so each restarts at 1.
    num_blocks = []
    previous_kind = None
    for kind, _ in items:
        if kind == "num":
            if previous_kind != "num":
                num_blocks.append([])
            num_blocks[-1].append(True)
        previous_kind = kind
    return items, len(num_blocks)


# --------------------------------------------------------------------------
# docx helpers
# --------------------------------------------------------------------------
def add_decimal_num(numbering) -> int:
    used = [int(n.get(qn("w:numId"))) for n in numbering.findall(qn("w:num"))]
    new_id = max(used) + 1
    num = OxmlElement("w:num")
    num.set(qn("w:numId"), str(new_id))
    abs_ref = OxmlElement("w:abstractNumId")
    abs_ref.set(qn("w:val"), str(DECIMAL_ABSTRACT_ID))
    num.append(abs_ref)
    numbering.append(num)
    return new_id


def set_num_id(ppr, num_id: int):
    num_pr = ppr.find(qn("w:numPr"))
    if num_pr is None:
        num_pr = OxmlElement("w:numPr")
        ppr.insert(0, num_pr)
    for child in list(num_pr):
        num_pr.remove(child)
    ilvl = OxmlElement("w:ilvl")
    ilvl.set(qn("w:val"), "0")
    nid = OxmlElement("w:numId")
    nid.set(qn("w:val"), str(num_id))
    num_pr.append(ilvl)
    num_pr.append(nid)


def style_run(run, bold=False):
    rpr = run._r.get_or_add_rPr()
    if bold:
        rpr.append(OxmlElement("w:b"))
    sz = OxmlElement("w:sz")
    sz.set(qn("w:val"), SZ)
    rpr.append(sz)
    sz_cs = OxmlElement("w:szCs")
    sz_cs.set(qn("w:val"), SZ)
    rpr.append(sz_cs)


def write_paragraph(doc, text, template_ppr, bold=False, bold_prefix=None):
    p = doc.add_paragraph()
    p._p.insert(0, copy.deepcopy(template_ppr))
    if bold_prefix:
        run = p.add_run(bold_prefix)
        style_run(run, bold=True)
        rest = text[len(bold_prefix):]
        if rest:
            run = p.add_run(rest)
            style_run(run, bold=bold)
    else:
        run = p.add_run(text)
        style_run(run, bold=bold)
    return p


# --------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------
def main():
    doc = docx.Document(str(SRC))
    original_texts = [p.text for p in doc.paragraphs]

    # Templates captured before deleting anything.
    h1_ppr = copy.deepcopy(doc.paragraphs[8]._p.find(qn("w:pPr")))
    h2_ppr = copy.deepcopy(doc.paragraphs[21]._p.find(qn("w:pPr")))
    body_ppr = copy.deepcopy(doc.paragraphs[9]._p.find(qn("w:pPr")))
    bullet_ppr = copy.deepcopy(doc.paragraphs[15]._p.find(qn("w:pPr")))
    number_ppr = copy.deepcopy(doc.paragraphs[24]._p.find(qn("w:pPr")))
    blank_ppr = copy.deepcopy(doc.paragraphs[13]._p.find(qn("w:pPr")))

    metadata_count = 8  # table + 7 metadata paragraphs + 1 blank are preserved
    for p in doc.paragraphs[metadata_count:]:
        p._p.getparent().remove(p._p)

    items, num_block_count = parse_markdown(MD.read_text(encoding="utf-8"))

    numbering = doc.part.numbering_part.element
    decimal_num_ids = [NUM_ID_DECIMAL_FIRST]
    for _ in range(num_block_count - 1):
        decimal_num_ids.append(add_decimal_num(numbering))

    block_index = 0
    active_num_id = NUM_ID_DECIMAL_FIRST
    previous_kind = None
    first_h1 = True
    for kind, payload in items:
        if kind == "h1":
            if not first_h1:
                doc.add_paragraph()._p.insert(0, copy.deepcopy(blank_ppr))
            write_paragraph(doc, payload, h1_ppr, bold=True)
            first_h1 = False
        elif kind in ("h2", "h3"):
            write_paragraph(doc, payload, h2_ppr, bold=True)
        elif kind == "bullet":
            write_paragraph(doc, payload, bullet_ppr)
        elif kind == "num":
            if previous_kind != "num":
                active_num_id = decimal_num_ids[block_index]
                block_index += 1
            ppr = copy.deepcopy(number_ppr)
            set_num_id(ppr, active_num_id)
            match = re.match(r"^([^:]{3,90}):\s+(.*)$", payload)
            prefix = (match.group(1) + ":") if match else None
            write_paragraph(doc, payload, ppr, bold_prefix=prefix)
        else:
            write_paragraph(doc, payload, body_ppr)

        previous_kind = kind

    doc.save(str(DST))
    print("saved:", DST.relative_to(ROOT))
    print("metadata paragraphs preserved:", metadata_count)
    return original_texts


if __name__ == "__main__":
    main()
