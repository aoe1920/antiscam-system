from io import BytesIO

from PIL import Image


def photo(fmt="JPEG", size=(60, 40), color=(90, 120, 160), **options):
    out = BytesIO()
    Image.new("RGB", size, color=color).save(out, format=fmt, **options)
    return out.getvalue()


def id_photos(**changes):
    files = {
        "citizen_id_front": ("mat-truoc.jpg", photo(), "image/jpeg"),
        "citizen_id_back": ("mat-sau.jpg", photo(color=(160, 120, 90)), "image/jpeg"),
        **changes,
    }
    return {name: file for name, file in files.items() if file is not None}
