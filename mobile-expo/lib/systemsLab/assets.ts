import { Asset } from 'expo-asset'
import { Directory, File, Paths } from 'expo-file-system'
import release from '../../systems-lab/release.json'

// Only a Metro asset from the signed app. MD5 detects cache corruption;
// build-time SHA-256 pins and byte-for-byte verification authenticate the inputs.
export async function prepareLab() {
  const asset = Asset.fromModule(require('../../systems-lab/pitot.html'))
  await asset.downloadAsync()
  if (!asset.localUri?.startsWith('file:///')) throw new Error('Missing local package')
  const dir = new Directory(Paths.cache, 'systems-lab', release.sha256)
  dir.create({ intermediates: true, idempotent: true })
  const file = new File(dir, 'pitot.html')
  if (!file.exists || file.md5 !== release.md5) {
    if (file.exists) file.delete()
    new File(asset.localUri).copy(file)
    if (file.md5 !== release.md5) throw new Error('Invalid package')
  }
  return file.uri
}
