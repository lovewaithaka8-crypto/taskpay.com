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
    throw new Error(`Unsupported file type (.${ext}). Allowed: PDF, DOC, DOCX, XLS, XLSX, ZIP, JPG, PNG, WebP.`);
  }
  if (file.type && !ALLOWED_SUBMISSION_MIME_TYPES.includes(file.type)) {
    throw new Error('File content type is not permitted. Upload PDF, DOC, DOCX, XLS, XLSX, ZIP, JPG, PNG, or WebP.');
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
  kind: 'logo' | 'favicon' | 'background' | 'dashboard_wallpaper'
): Promise<string> {
  const allowed =
    kind === 'favicon'
      ? ['image/png', 'image/svg+xml', 'image/x-icon', 'image/vnd.microsoft.icon', 'image/webp']
      : ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];
  if (file.type && !allowed.includes(file.type)) {
    throw new Error(
      kind === 'favicon'
        ? 'Upload a valid favicon image (PNG, SVG, ICO, or WebP).'
        : 'Upload a valid image file (PNG, JPG, WebP, or SVG).'
    );
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be 10 MB or smaller.');
  }
  const safeName = `${kind}_${Date.now()}_${cleanFileName(file.name)}`;
  const storageRef = ref(storage, `branding/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type || 'image/png' });
  return getDownloadURL(storageRef);
}

export async function uploadMarketplaceAttachment(
  scope: 'tasks' | 'submissions' | 'connect',
  entityId: string,
  file: File,
  maxSizeMb = 15
): Promise<{ url: string; name: string }> {
  return uploadValidatedDocument(`marketplace/${scope}/${entityId}`, file, maxSizeMb);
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

export async function uploadComplaintAttachment(
  clientId: string,
  complaintId: string,
  file: File
): Promise<{ url: string; name: string }> {
  return uploadValidatedDocument(`complaints/${clientId}/${complaintId}`, file, 10);
}

export async function uploadReviewAvatar(clientId: string, file: File): Promise<string> {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (file.type && !allowed.includes(file.type)) {
    throw new Error('Upload a valid profile photo (JPG, PNG, or WebP).');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Profile photo must be 5 MB or smaller.');
  }
  const safeName = `avatar_${Date.now()}_${cleanFileName(file.name)}`;
  const storageRef = ref(storage, `reviews/${clientId}/${safeName}`);
  await uploadBytes(storageRef, file, { contentType: file.type || 'image/png' });
  return getDownloadURL(storageRef);
}
