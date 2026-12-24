#!/usr/bin/env bash
# The six photographs build.py needs (Poly Haven, CC0), 4k, about 20 MB each:  tools/sky/fetch.sh /some/new/folder   then   SKY_HDR=/some/new/folder /opt/bvenv/bin/python tools/sky/build.py
set -e; mkdir -p "$1"; for n in kloofendal_48d_partly_cloudy_puresky kloppenheim_06_puresky sunflowers_puresky overcast_soil_puresky rocky_ridge_puresky rogland_clear_night; do curl -fsS -A "asset-tool/1.0" -o "$1/${n%_puresky}_4k.hdr" "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/${n}_4k.hdr"; done
