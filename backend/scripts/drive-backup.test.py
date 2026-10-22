import importlib.util
import io
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('drive_backup', Path(__file__).with_name('drive-backup.py'))
backup = importlib.util.module_from_spec(spec)
spec.loader.exec_module(backup)


class BackupSafetyTests(unittest.TestCase):
    def test_rejects_paths_instead_of_backup_names(self):
        for name in ['../../etc/passwd', '/BACKUP/example', 'doublecrm-full-20261022-120000.tar.gz;id']:
            with self.assertRaises(ValueError):
                backup.validate_name(name)
        backup.validate_name('doublecrm-full-20261022-120000.tar.gz')

    def test_live_restore_requires_explicit_confirmation_before_database_access(self):
        with patch.object(backup, 'db') as db:
            with self.assertRaises(ValueError):
                backup.restore('doublecrm-full-20261022-120000.tar.gz', '')
            db.assert_not_called()

    def test_archive_traversal_is_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            archive = root / 'unsafe.tar.gz'
            with tarfile.open(archive, 'w:gz') as tar:
                member = tarfile.TarInfo('../escape')
                member.size = 1
                tar.addfile(member, io.BytesIO(b'x'))
            with patch.object(backup, 'ROOT', root):
                with self.assertRaises(ValueError):
                    with backup.unpack(archive):
                        pass
            self.assertFalse((root.parent / 'escape').exists())

    def test_corrupted_payload_rejected_before_restore(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            archive = root / 'bad.tar.gz'
            contents = {'database.dump': b'corrupt', 'files.tar.gz': b'files',
                        'manifest.json': json.dumps({'format': 'doublecrm-drive-v1', 'sha256': {'database.dump': '0' * 64}}).encode()}
            with tarfile.open(archive, 'w:gz') as tar:
                for name, value in contents.items():
                    member = tarfile.TarInfo(name)
                    member.size = len(value)
                    tar.addfile(member, io.BytesIO(value))
            with patch.object(backup, 'ROOT', root), patch.object(backup, 'db') as db:
                with self.assertRaises(ValueError):
                    with backup.unpack(archive):
                        pass
                db.assert_not_called()


if __name__ == '__main__':
    unittest.main()
