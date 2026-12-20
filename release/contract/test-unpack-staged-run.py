import hashlib
import importlib.util
import io
import json
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path

here = Path(__file__).parent
spec = importlib.util.spec_from_file_location('unpack_review', here / 'unpack-staged-run.py')
parser = importlib.util.module_from_spec(spec)
spec.loader.exec_module(parser)


def wrap(directory, archive, proof=None, extras=False):
    with zipfile.ZipFile(directory / 'checked-portal-release.zip', 'x') as out:
        out.writestr('portal-release.tar.gz', archive)
        if extras:
            out.writestr('wrong.bin', b'x')
    with zipfile.ZipFile(directory / 'staging-proof.zip', 'x') as out:
        out.writestr('staging-proof.json', json.dumps(proof or {'archive': hashlib.sha256(archive).hexdigest()}))


class ReviewExtraction(unittest.TestCase):
    def test_negative_and_review_archive(self):
        for body, valid in [(None, True), ('deploy/../outside', False), ('deploy/explore/portal-runtime.json', False),
                            ('deploy/explore/_routes.json', False), ('deploy/guide/portal-runtime.json', False), ('deploy/guide/_worker.js', False), ('deploy/explore/item.js', False), ('deploy/favicon.ico', True), ('deploy/not-the-favicon.ico', False)]:
            with self.subTest(body=body), tempfile.TemporaryDirectory() as scratch:
                directory = Path(scratch)
                stream = io.BytesIO()
                with tarfile.open(fileobj=stream, mode='w:gz') as archive:
                    for directory_name in ['deploy', 'deploy/explore', 'deploy/explore/admissions', 'deploy/explore/admissions/guide', 'deploy/guide']:
                        item = tarfile.TarInfo(directory_name)
                        item.type = tarfile.DIRTYPE
                        archive.addfile(item)
                    for filename in ['404.html', '_headers', '_redirects', 'explore/index.html', 'explore/admissions/index.html', 'explore/admissions/guide/index.html', 'guide/index.html','guide/guide-coverage.json']:
                        item = tarfile.TarInfo('deploy/' + filename)
                        item.size = 1
                        archive.addfile(item, io.BytesIO(b'x'))
                    if body:
                        item = tarfile.TarInfo(body)
                        item.type = tarfile.SYMTYPE if body.endswith('item.js') else tarfile.REGTYPE
                        item.linkname = 'outside'
                        archive.addfile(item, io.BytesIO() if item.isfile() else None)
                wrap(directory, stream.getvalue())
                if valid:
                    parser.unpack(directory)
                    self.assertEqual((directory/'deploy/explore/admissions/index.html').read_bytes(), b'x')
                else:
                    with self.assertRaises(ValueError):
                        parser.unpack(directory)

    def test_extra_zip_member_and_hash_mismatch(self):
        for extras, proof in [(True, None), (False, {'archive':'0'*64})]:
            with self.subTest(extras=extras), tempfile.TemporaryDirectory() as scratch:
                directory = Path(scratch)
                wrap(directory, b'fixture', proof, extras)
                with self.assertRaises(ValueError):
                    parser.unpack(directory)


if __name__ == '__main__':
    unittest.main()
