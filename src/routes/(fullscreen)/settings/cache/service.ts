export const formatLimit = (limit: number) => {
  return limit === Infinity ? "무제한" : `${limit / 1024 ** 3} GiB`;
};
