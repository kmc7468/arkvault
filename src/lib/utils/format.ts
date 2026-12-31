const pad2 = (num: number) => num.toString().padStart(2, "0");

export const formatDate = (date: Date) => {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${year}. ${month}. ${day}.`;
};

export const formatMonthDay = (date: Date, now = new Date()) => {
  const monthDay = `${date.getMonth() + 1}월 ${date.getDate()}일`;
  return date.getFullYear() === now.getFullYear()
    ? monthDay
    : `${date.getFullYear()}년 ${monthDay}`;
};

export const formatDateSortable = (date: Date) => {
  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  return `${year}${month}${day}`;
};

export const formatDateTime = (date: Date) => {
  const dateFormatted = formatDate(date);
  const hours = date.getHours();
  const minutes = date.getMinutes();
  return `${dateFormatted} ${pad2(hours)}:${pad2(minutes)}`;
};

export const formatDuration = (seconds: number) => {
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  return hours > 0
    ? `${hours}:${pad2(minutes)}:${pad2(total % 60)}`
    : `${minutes}:${pad2(total % 60)}`;
};

export const formatFileSize = (size: number) => {
  const toFixed = (value: number) => value.toFixed(Number.isInteger(value) ? 0 : 1);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${toFixed(size / 1024)} KiB`;
  if (size < 1024 * 1024 * 1024) return `${toFixed(size / 1024 / 1024)} MiB`;
  return `${toFixed(size / 1024 / 1024 / 1024)} GiB`;
};

export const formatNetworkSpeed = (speed: number) => {
  if (speed < 1000) return `${speed} bps`;
  if (speed < 1000 * 1000) return `${(speed / 1000).toFixed(1)} kbps`;
  if (speed < 1000 * 1000 * 1000) return `${(speed / 1000 / 1000).toFixed(1)} Mbps`;
  return `${(speed / 1000 / 1000 / 1000).toFixed(1)} Gbps`;
};
