// Page 0 shows all rows. View Less (-1) restores the previous page.
export function paginate(list, state, pageIndex, pageSize) {
  const size = pageSize ?? state.pageInfo.pageSize;
  const viewAllFlag = pageIndex === 0;
  const requested = pageIndex === -1 || viewAllFlag ? state.lastPage : pageIndex;
  const lastPage = requested > 0 && (requested - 1) * size < list.length ? requested : 1;
  const start = (lastPage - 1) * size;
  return {
    viewAllFlag,
    lastPage,
    list: viewAllFlag ? list : list.slice(start, start + size),
    pageInfo: { page: viewAllFlag ? 0 : lastPage, pageSize: size, total: list.length },
  };
}
