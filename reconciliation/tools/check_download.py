"""Verify the public offline archive against the files used for the live demo."""
from pathlib import Path
from zipfile import ZipFile
import sys

root = Path(__file__).resolve().parents[1]
with ZipFile(root / "downloads/O2C-Trial.zip") as archive:
    assert archive.testzip() is None
    assert len(archive.namelist()) == 4
    page = archive.read("O2C-Trial/O2C-Check.html")
    assert page == (root.parent / "agent/app/static/O2C-Check.html").read_bytes()
    for template in ("invoices_template.csv", "payments_template.csv"):
        assert archive.read("O2C-Trial/" + template) == (root / "samples" / template).read_bytes()
    assert archive.read("O2C-Trial/使用指南.pdf").startswith(b"%PDF")
    (Path(sys.argv[1]) / "O2C-Check.html").write_bytes(page)
print("PASS offline trial matches served page and input templates")
