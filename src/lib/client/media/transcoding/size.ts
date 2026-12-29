// Encoders require even sizes
export const toEven = (size: number) => Math.max(2, Math.round(size / 2) * 2);
