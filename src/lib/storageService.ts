import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from './firebase';
import { ALLOWED_SUBMISSION_EXTENSIONS, ALLOWED_SUBMISSION_MIME_TYPES } from './validators';

function cleanFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}

export async function uploadValidatedDocument(
  pathPrefix: string,
  file: File,
  maxSizeMb: number
): Promise<{ url: string; name: string }> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (!ALLOWED_SUBMISSION_EXTENSIONS.includes(ext)) {
    throw new Error(`Unsupported file type (.${ext}). Allowed: PDF, DOC, DOCX, JPG, PNG.`);
  }
  if (file.type && !ALLOWED_SUBMISSION_MIME_TYPES.includes(file.type)) {
    throw new Error('File content type is not permitted. Upload PDF, DOC, DOCX, JPG, or PNG.');
  }
  if (file.size > maxSizeMb * 1024 * 1024) {
    throw new Error(`File exceeds the maximum upload limit of ${maxSizeMb} MB.`);
  }

  const safeName = `${Date.now()}_${cleanFileName(file.name)}`;
  const storageRef = ref(storage, `${pathPrefix}/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type || 'application/octet-stream' });
  const url = await getDownloadURL(storageRef);
  return { url, name: file.name };
}

export async function uploadBrandingMedia(
  file: File,
  kind: 'logo' | 'background'
): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
  if (!allowed.includes(file.type)) {
    throw new Error('Upload a valid image file (PNG, JPG, WebP, or SVG).');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be 10 MB or smaller.');
  }
  const safeName = `${kind}_${Date.now()}_${cleanFileName(file.name)}`;
  const storageRef = ref(storage, `branding/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}

export async function uploadCampaignVideo(campaignId: string, file: File): Promise<string> {
  const allowed = ['video/mp4', 'video/webm'];
  if (!allowed.includes(file.type)) {
    throw new Error('Upload an MP4 or WebM video file.');
  }
  if (file.size > 100 * 1024 * 1024) {
    throw new Error('Video file must be 100 MB or smaller.');
  }
  const safeName = `${Date.now()}_${cleanFileName(file.name)}`;
  const storageRef = ref(storage, `videos/${campaignId}/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type });
  return getDownloadURL(storageRef);
}
