"""Produce a local Capacitor web bundle from reviewed public assets only.

Does not build IPA/AAB, register stores, charge customers, or ship private data.
"""
from pathlib import Path
import subprocess
import tempfile
import sys
import shutil

ROOT=Path(__file__).resolve().parents[1]
MOBILE=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT))
import build_site

# Developer consoles and old checkout experiments never enter a native build.
EXCLUDE={
    "general-test-console.html","general-test-console.js",
    "general-three-day-test-checkout.js","general-subscription-test-checkout.js",
    "general-sandbox-sample.js","premium-test.html","premium-test.js",
    "share-adult.html","ads.txt","CNAME","robots.txt","sitemap.xml",
}
STORE_RELEASE_READY=False


def prepare(destination: Path | None = None) -> dict:
    if STORE_RELEASE_READY:
        raise RuntimeError("Native store distribution requires reviewed platform billing")
    destination=(destination or MOBILE/"www").resolve()
    if destination.exists():
        raise FileExistsError("Refusing to overwrite a prior native package without explicit cleanup")
    sha=subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()
    with tempfile.TemporaryDirectory(prefix="vq-native-public-") as tmp:
        stage=Path(tmp)/"public"
        build_site.build(ROOT,stage,sha)
        destination.mkdir(parents=True)
        for item in stage.iterdir():
            if item.name in EXCLUDE or item.name=="deployment.json":
                continue
            target=destination/item.name
            if item.is_dir():
                shutil.copytree(item,target)
            elif item.is_file():
                shutil.copy2(item,target)
    for unsafe in EXCLUDE:
        if (destination/unsafe).exists():
            raise RuntimeError("Native bundle accidentally includes a developer console")
    for required in ("index.html","manifest.webmanifest","questions.js","service-worker.js"):
        if not (destination/required).is_file():
            raise RuntimeError("Native bundle missing public core "+required)
    return {"status":"LOCAL_NATIVE_SCAFFOLD_ONLY","store_submission_ready":False,
            "paid_access_enabled":False,"adult_content_included":False,
            "source_commit":sha}


if __name__=="__main__":
    print(prepare())
