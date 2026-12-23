import React, { Component } from "react";
import { Link } from "react-router-dom";
import "./PageSummary.css";

class PageSummary extends Component {
  render() {
    const total = this.props.pageInfo.total;
    const page = this.props.pageInfo.page;

    let pageStart;
    let pageEnd;
    if (total === 0) {
      pageStart = pageEnd = 0;
    } else if (page === 0) {
      pageStart = 1;
      pageEnd = total;
    } else {
      pageStart = (page - 1) * this.props.pageInfo.pageSize + 1;
      pageEnd = parseInt(pageStart) + parseInt(this.props.pageInfo.pageSize) - 1;
      pageEnd = pageEnd > total ? total : pageEnd;
    }
    if (this.props.mid === undefined) {
      return (
        <li className="total">
          <span id="summaryCount">
            {pageStart}-{pageEnd} of {total}
          </span>
        </li>
      );
    } else {
      return (
        <span style={{ display: "block", textAlign: "center" }} id="summaryCount">
          Viewing {pageStart}-{pageEnd} of {total}
        </span>
      );
    }
  }
}

export default PageSummary;
