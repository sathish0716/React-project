const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary');

const UPLOADS_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), 'connectx-uploads')
  : path.join(__dirname, '..', 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function classifyResourceType(mimeType = '') {
  if (mimeType.startsWith('image/')) return 'image';
  if (mimeType.startsWith('video/')) return 'video';
  if (mimeType.startsWith('audio/')) return 'audio';
  return 'file';
}

function safeExtension(originalname = '', mimeType = '') {
  const ext = path.extname(originalname).toLowerCase().replace(/[^a-z0-9.]/g, '');
  if (ext && ext.length <= 10) return ext;
  const map = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp',
    'application/pdf': '.pdf',
    'text/plain': '.txt',
  };
  return map[mimeType] || '';
}

async function uploadBuffer(file, folder = 'connectx') {
  if (!file || !file.buffer) {
    throw new Error('No file buffer provided');
  }

  const resourceType = classifyResourceType(file.mimetype);

  if (isCloudinaryConfigured()) {
    const cloudType = resourceType === 'image' ? 'image' : resourceType === 'video' ? 'video' : 'raw';
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: cloudType,
        },
        (err, res) => {
          if (err) reject(err);
          else resolve(res);
        }
      );
      stream.end(file.buffer);
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      filename: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      resourceType,
    };
  }

  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${safeExtension(
    file.originalname,
    file.mimetype
  )}`;
  const targetPath = path.join(UPLOADS_DIR, uniqueName);
  await fs.promises.writeFile(targetPath, file.buffer);

  return {
    url: `/uploads/${uniqueName}`,
    publicId: uniqueName,
    filename: file.originalname,
    mimeType: file.mimetype,
    size: file.size,
    resourceType,
  };
}

async function deleteStoredFile(publicId, resourceType = 'image') {
  if (!publicId) return;
  if (isCloudinaryConfigured()) {
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: resourceType });
    } catch {
      // Ignore cleanup failures
    }
    return;
  }

  const localPath = path.join(UPLOADS_DIR, path.basename(publicId));
  if (fs.existsSync(localPath)) {
    await fs.promises.unlink(localPath).catch(() => {});
  }
}

module.exports = { uploadBuffer, deleteStoredFile, classifyResourceType, UPLOADS_DIR };
