"""Compare estimated optical Z to optional independent ground truth images."""
from pathlib import Path
import argparse,io,json
from zipfile import ZipFile
import numpy as np
from PIL import Image
def check(archive,folder):
    truth_count=0
    samples=[];rel=[]
    with ZipFile(archive) as z:
        for line in z.read("run.jsonl").splitlines():
            row=json.loads(line)
            x=np.asarray(Image.open(io.BytesIO(z.read(row['depth']))),dtype=float)
            y=np.asarray(Image.open(Path(folder)/f"z{row['index']:03d}.png"),dtype=float)
            assert x.shape==y.shape
            ok=(y>=650)&(y<=12000)
            truth_count+=int(ok.sum())
            matches=ok&(x>0)
            samples.extend(abs(x[matches]-y[matches]))
            rel.extend(abs(x[matches]-y[matches])/y[matches])
    if not samples:raise ValueError("No valid matched pixels")
    return dict(matched=len(samples),reference=truth_count,coverage_percent=round(len(samples)*100/truth_count,3),
                median_abs_error_mm=float(np.median(samples)),p90_abs_error_mm=float(np.percentile(samples,90)),
                mean_abs_error_mm=round(float(np.mean(samples)),2),below_10_percent_relative=round(float(100*np.mean(np.array(rel)<.10)),2))
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('estimate')
    parser.add_argument('reference')
    args=parser.parse_args()
    print(json.dumps(check(args.estimate,args.reference),indent=2))
