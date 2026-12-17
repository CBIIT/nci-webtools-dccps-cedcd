import React, { Component } from "react";
import "./Paging.css";

class Paging extends Component {
  render() {
    let pageInfo = this.props.pageInfo;
    if (pageInfo.page == 0) {
      return (
        <div id="summaryPager" className="table-pager">
          <button type="button" id="view_less" className="anchor-button" onClick={() => this.props.onClick(-1)}>
            View Less
          </button>
        </div>
      );
    } else {
      let totalPage = Math.ceil(pageInfo.total / pageInfo.pageSize);
      let previous;
      if (pageInfo.page > 1) {
        const idx = pageInfo.page - 1;
        previous = (
          <button type="button" id="previous" className="anchor-button arrow prev" onClick={() => this.props.onClick(idx)}>
            previous
          </button>
        );
      } else {
        previous = "";
      }

      let next;
      if (pageInfo.page < totalPage) {
        const idx = pageInfo.page + 1;
        next = (
          <button type="button" id="next" className="anchor-button arrow next" onClick={() => this.props.onClick(idx)}>
            next
          </button>
        );
      } else {
        next = "";
      }

      let pages = [];
      for (let i = pageInfo.page - 5; i < pageInfo.page + 5; i++) {
        if (i >= 1 && i <= totalPage) {
          pages.push(i);
        }
      }

      const pagesHtml = pages.map((item, index) => {
        const cls = item == pageInfo.page ? "anchor-button active" : "anchor-button";
        return (
          <button type="button" key={item} className={cls} onClick={() => this.props.onClick(item)}>
            {item}
          </button>
        );
      });

      return (
        <div id="summaryPager" className="table-pager">
          {previous}
          {pagesHtml}
          {next}
          <button type="button" id="view_all" className="anchor-button" onClick={() => this.props.onClick(0)}>
            View All
          </button>
        </div>
      );
    }
  }
}

export default Paging;
