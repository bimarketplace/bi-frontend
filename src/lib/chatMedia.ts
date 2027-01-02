import axios from "axios";

const getApiUrl = () =>
  (process.env.NEXT_PUBLIC_API_URL || "https://bi-backend-1tf6.onrender.com").replace(/\/+$/, "");

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;
export const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
export const VIDEO_MAX_SECONDS = 60;
export const MAX_ITEMS_PER_SEND = 5;

/** A photo or video picked in the chat, ready to preview and send. */
export interface PickedMedia {
  key: string;
  file: File;
  type: "image" | "video";
  previewUrl: string;
  duration?: number;
  caption: string;
}

interface UploadSignature {
  cloud_name: string;
  api_key: string;
  timestamp: number;
  folder: string;
  signature: string;
}

export interface UploadedMedia {
  public_id: string;
  resource_type: "image" | "video";
}

const newKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const readVideoDuration = (url: string) =>
  new Promise<number>((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "metadata";
    video.onloadedmetadata = () => resolve(video.duration);
    video.onerror = () => reject(new Error("Could not read the video."));
    video.src = url;
  });

/** Checks a picked file against the limits. Throws a message fit to show. */
export const prepareMedia = async (file: File): Promise<PickedMedia> => {
  const isVideo = file.type.startsWith("video/");
  const isImage = file.type.startsWith("image/");
  if (!isVideo && !isImage) throw new Error("Only photos and videos can be sent.");

  const previewUrl = URL.createObjectURL(file);
  if (isImage) {
    if (file.size > IMAGE_MAX_BYTES * 4) {
      URL.revokeObjectURL(previewUrl);
      throw new Error("That photo is too large.");
    }
    return { key: newKey(), file, type: "image", previewUrl, caption: "" };
  }

  if (file.size > VIDEO_MAX_BYTES) {
    URL.revokeObjectURL(previewUrl);
    throw new Error("Videos must be under 50 MB.");
  }
  let duration = 0;
  try {
    duration = await readVideoDuration(previewUrl);
  } catch {
    // Some phones cannot read the length here; the server still checks it.
  }
  if (duration > VIDEO_MAX_SECONDS + 1) {
    URL.revokeObjectURL(previewUrl);
    throw new Error("Videos must be 60 seconds or shorter.");
  }
  return { key: newKey(), file, type: "video", previewUrl, duration, caption: "" };
};

/** Shrinks a photo to at most 1600px wide so it uploads fast on mobile data. */
const compressImage = async (file: File): Promise<Blob> => {
  if (file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size <= 1.5 * 1024 * 1024) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
};

const getUploadSignature = async (conversationId: number, token: string) => {
  const response = await axios.post<UploadSignature>(
    `${getApiUrl()}/api/conversations/${conversationId}/media-signature/`,
    {},
    { headers: { Authorization: `Bearer ${token}` } },
  );
  return response.data;
};

/** Uploads straight to Cloudinary (never through our server), reporting progress 0-1. */
export const uploadChatMedia = async (
  item: PickedMedia,
  conversationId: number,
  token: string,
  onProgress: (progress: number) => void,
): Promise<UploadedMedia> => {
  const signature = await getUploadSignature(conversationId, token);
  const body = item.type === "image" ? await compressImage(item.file) : item.file;
  if (item.type === "image" && body.size > IMAGE_MAX_BYTES) {
    throw new Error("Photos must be under 10 MB.");
  }

  const form = new FormData();
  form.append("file", body);
  form.append("api_key", signature.api_key);
  form.append("timestamp", String(signature.timestamp));
  form.append("folder", signature.folder);
  form.append("signature", signature.signature);

  return new Promise<UploadedMedia>((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(
      "POST",
      `https://api.cloudinary.com/v1_1/${signature.cloud_name}/${item.type}/upload`,
    );
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(event.loaded / event.total);
    };
    request.onload = () => {
      try {
        const result = JSON.parse(request.responseText);
        if (request.status >= 200 && request.status < 300 && result.public_id) {
          resolve({ public_id: result.public_id, resource_type: item.type });
        } else {
          reject(new Error(result?.error?.message || "Upload failed."));
        }
      } catch {
        reject(new Error("Upload failed."));
      }
    };
    request.onerror = () => reject(new Error("Upload failed. Check your connection."));
    request.send(form);
  });
};

export const formatDuration = (seconds?: number | null) => {
  if (!seconds || !Number.isFinite(seconds)) return "";
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};
