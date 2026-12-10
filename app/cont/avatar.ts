export const avatarFormats = ["image/jpeg", "image/png", "image/webp"];
export const maxAvatarBytes = 5 * 1024 * 1024;
export const avatarEndpoint = "/api/cont/avatar";

export function validAvatarId(id: string) {
  return /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
}
