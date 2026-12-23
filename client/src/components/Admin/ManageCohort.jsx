import React, { Component } from "react";
import { Link } from "react-router-dom";
import { withBasename } from "../../basename";
import { connect } from "react-redux";
import PageSummary from "../PageSummary/PageSummary";
import Paging from "../Paging/Paging";
import { paginate } from "./paginate";
import CohortStatusList from "./CohortStatusList";
import TableHeaderManageCohort from "./TableHeaderManageCohort";
import PageSizeSelect from "../controls/PageSizeSelect";
import { isNull } from "lodash";

import "./ManageCohort.css";

class ManageCohort extends Component {
  _isMounted = false;
  constructor(props) {
    super(props);
    this.state = {
      result: {},
      list: [],
      dataList: [],
      filter: {
        cohortStatus: [],
        cohortSearch: "",
      },
      orderBy: {
        column: "name",
        order: "asc",
      },
      pageInfo: { page: 1, pageSize: 15, total: 0 },
      lastPage: 1,
      viewAllFlag: false,
    };
    this.toFocus = React.createRef();
  }

  refreshDataList(pageIndex, cohortSearch, cohortStatus, pageSize, orderByColumn) {
    const state = Object.assign({}, this.state);
    let filter = state.filter;
    let orderBy = state.orderBy;
    let list = state.dataList;

    //update CohortSearch Value
    if (!isNull(cohortSearch)) filter.cohortSearch = cohortSearch;

    //Refresh cohort statuses array
    if (!isNull(cohortStatus)) {
      let idx = filter.cohortStatus.indexOf(cohortStatus);
      if (idx > -1) {
        //remove element
        filter.cohortStatus.splice(idx, 1);
      } else {
        //add element
        filter.cohortStatus.push(cohortStatus);
      }
    }

    if (!["", "", undefined, null].includes(filter.cohortSearch)) {
      list = list.filter(function (item) {
        if (filter.cohortStatus.length > 0 && !filter.cohortStatus.includes(item.status_id)) return false;
        if (item.name.toLowerCase().includes(filter.cohortSearch.toLowerCase())) return true;
        if (item.acronym.toLowerCase().includes(filter.cohortSearch.toLowerCase())) return true;
        return false;
      });
    } else {
      list = list.filter(function (item) {
        if (filter.cohortStatus.length > 0 && !filter.cohortStatus.includes(item.status_id)) return false;
        return true;
      });
    }

    if (!isNull(orderByColumn)) {
      if (orderByColumn == orderBy.column) {
        orderBy.order = orderBy.order === "asc" ? "desc" : "asc";
      } else {
        orderBy.column = orderByColumn;
        orderBy.order = "asc";
      }
    }

    if ("update_time".includes(orderBy.column)) {
      list = list.sort((a, b) => {
        let [aValue, bValue] = [a[orderBy.column], b[orderBy.column]].map((e) => e || "");

        if (aValue == bValue) {
          return a.name.localeCompare(b.name);
        } else {
          return orderBy.order === "asc"
            ? (aValue === "Never" ? new Date("01/01/3000").getTime() : new Date(aValue).getTime()) -
                (bValue === "Never" ? new Date("01/01/3000").getTime() : new Date(bValue).getTime())
            : (bValue === "Never" ? new Date("01/01/2000").getTime() : new Date(bValue).getTime()) -
                (aValue === "Never" ? new Date("01/01/2000").getTime() : new Date(aValue).getTime());
        }
      });
    } else if ("submit_by".includes(orderBy.column)) {
      list = list.sort((a, b) => {
        let [aValue, bValue] = [a[orderBy.column], b[orderBy.column]].map((e) => e || "");

        if (aValue == bValue) {
          return a.name.localeCompare(b.name);
        } else {
          return orderBy.order === "asc"
            ? (aValue === "N/A" ? "ZZZ" : aValue).localeCompare(bValue === "N/A" ? "ZZZ" : bValue)
            : (bValue === "N/A" ? "aaa" : bValue).localeCompare(aValue === "N/A" ? "aaa" : aValue);
        }
      });
    } else {
      list = list.sort((a, b) => {
        let [aValue, bValue] = [a[orderBy.column], b[orderBy.column]].map((e) => e || "");

        if (aValue == bValue) {
          return a.name.localeCompare(b.name);
        } else {
          return orderBy.order === "asc" ? aValue.localeCompare(bValue) : bValue.localeCompare(aValue);
        }
      });
    }

    this.setState({ filter, orderBy, ...paginate(list, state, pageIndex, pageSize) });
  }

  handleCohortStatusClick = (v) => {
    this.refreshDataList(null, null, v.id, null, null);
  };
  handleCohortSearchChange(changeEvent) {
    this.refreshDataList(null, changeEvent.target.value, null, null, null);
  }

  handleCohortPageSizeChange = (e) => {
    this.refreshDataList(1, null, null, +e.target.value, null);
  };

  clearFilter = () => {
    const state = Object.assign({}, this.state);

    let list = state.dataList;
    let filter = {
      cohortStatus: [],
      cohortSearch: "",
    };
    this.setState({ filter, ...paginate(list, state, 1) });
  };

  componentDidMount() {
    this._isMounted = true;
    this.loadingData();
  }

  componentWillUnmount() {
    this._isMounted = false;
  }

  gotoPage(i) {
    this.refreshDataList(i, null, null, null, null);
  }

  loadingData = () => {
    const { filter, orderBy, pageInfo } = this.state;
    const reqBody = { filter, orderBy, paging: { ...pageInfo, page: -1 } };

    fetch("/api/managecohort/admincohortlist", {
      method: "POST",
      body: JSON.stringify(reqBody),
      headers: {
        "Content-Type": "application/json",
      },
    })
      .then((res) => res.json())
      .then((result) => {
        if (!this._isMounted) return;
        // Apply the current filters, including searches entered while the list was loading.
        this.setState({ dataList: result.data.list }, () => {
          this.refreshDataList(this.state.pageInfo.page, null, null, null, null);
        });
      });
  };

  handleOrderBy(column) {
    this.refreshDataList(this.state.pageInfo.page, null, null, null, column);
  }

  resetCohortStatus = (cohortID, currStatus) => {
    let usid = this.props.user;
    if (["submitted"].includes(currStatus.toLowerCase())) {
      let nextStatus = "in review";
      fetch(`/api/questionnaire/reset_cohort_status/${cohortID}/${nextStatus}/${usid}`, {
        method: "POST",
      })
        .then((res) => res.json())
        .then((result) => {
          if (result && result.status === 200) {
            return true;
          }
        });
    }
  };

  reviewCohort = (e, id, status) => {
    e.preventDefault();
    let review_url = `/admin/viewcohort/${id}`;
    if (["submitted"].includes(status.toLowerCase())) this.resetCohortStatus(id, status);

    window.location.assign(window.location.origin + withBasename(review_url));
  };

  renderTableHeader(title, width) {
    return (
      <TableHeaderManageCohort
        width={width}
        value={title}
        orderBy={this.state.orderBy}
        onClick={() => this.handleOrderBy(title)}
      />
    );
  }

  render() {
    const list = this.state.list;
    let content = list.map((item, index) => {
      let id = item.id;
      return (
        <tr key={id}>
          <td>
            <Link to={`/admin/activitylog/${item.acronym}`}>{item.name}</Link>
          </td>
          <td>
            <Link to={`/admin/activitylog/${item.acronym}`}>{item.acronym}</Link>
          </td>
          <td className="text-capitalize">{item.status}</td>
          <td>{item.type}</td>
          <td>{item.ver}</td>
          <td>{item.submit_by}</td>
          <td>{item.update_time}</td>
          <td>
            <Link
              to={`/admin/viewcohort/${id}`}
              onClick={(e) => {
                this.reviewCohort(e, id, item.status);
              }}>
              {["submitted", "in review"].includes(item.status.toLowerCase()) ? "Review" : "View"}
            </Link>
          </td>
        </tr>
      );
    });
    if (content.length === 0) {
      content = (
        <tr>
          <td colSpan="6">Nothing to display</td>
        </tr>
      );
    }

    return (
      <div>
        <h1 className="welcome pg-title">Manage Cohorts</h1>
        <p className="welcome">
          The list below contains all the published and unpublished cohorts currently registered on the CEDCD website.
        </p>
        <p></p>
        <div
          className="d-flex flex-wrap flex-fill justify-content-between mx-4"
          style={{ verticalAlign: "middle", marginBottom: "-15px" }}>
          <div className="d-flex flex-wrap flex-fill justify-content-left">
            <div
              className="me-3 mb-0"
              style={{
                width: "290px",
                minWidth: "175px",
                margin: "0",
                padding: "0",
                boxSizing: "border-box",
                position: "relative",
              }}>
              <input
                type="text"
                className="form-control"
                style={{ paddingLeft: "1rem", borderRadius: "5px" }}
                value={this.state.filter.cohortSearch}
                placeholder="Search with key word "
                onChange={(e) => this.handleCohortSearchChange(e)}
              />
              <i
                className="fa fa-search"
                style={{
                  width: "100%",
                  pointerEvents: "none",
                  position: "absolute",
                  bottom: "45%",
                  right: "-45%",
                  borderRadius: "5px",
                }}></i>
            </div>

            <div id="cohortStatus" className="filter-component me-2" style={{ minWidth: "125px" }}>
              <CohortStatusList
                hasUnknown={true}
                values={this.state.filter.cohortStatus}
                displayMax="0"
                onClick={this.handleCohortStatusClick}
              />
            </div>
            <div>
              <button
                type="button"
                className="anchor-button linkButton"
                onClick={this.clearFilter}
                style={{ color: "#23527c", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                <i className="fas fa-times"></i> Clear{" "}
              </button>
            </div>

            <div className="manageCohortClearAll mx-0">
              <Link
                className="linkButton"
                style={{
                  color: "blue",
                  textDecorationLine: "underline",
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                  textOverflow: "ellipsis",
                }}
                to={`/admin/newcohort`}
                onClick={this.saveHistory}>
                Add New Cohort
              </Link>
              <Link
                className="linkButton"
                style={{
                  color: "blue",
                  textDecorationLine: "underline",
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                  textOverflow: "ellipsis",
                }}
                to={`/admin/editcohort`}
                onClick={this.saveHistory}>
                Edit Cohort
              </Link>
            </div>
          </div>

          <div style={{ verticalAlign: "middle" }}>
            <div style={{ display: "flex", justifyContent: "right", paddingRight: "0px" }}>
              <div style={{ paddingRight: "1rem", position: "relative", paddingTop: "10px" }}>
                <PageSummary pageInfo={this.state.pageInfo} mid="true" />
              </div>
              <div style={{ paddingRight: "1px", paddingTop: "5px", position: "relative" }}>
                <Paging pageInfo={this.state.pageInfo} onClick={(i) => this.gotoPage(i)} />
              </div>
            </div>
          </div>
        </div>

        <div className="table-inner col-md-12">
          <div className="cedcd-table home">
            <div>
              <table cellSpacing="0" cellPadding="5" useaccessibleheaders="true" showheaders="true" id="cohortGridView">
                <thead>
                  <tr id="summaryHeader" className="col-header">
                    {this.renderTableHeader("name", "30%")}
                    {this.renderTableHeader("acronym", "10%")}
                    {this.renderTableHeader("status", "10%")}
                    {this.renderTableHeader("type", "10%")}
                    {this.renderTableHeader("ver", "5%")}
                    {this.renderTableHeader("submit_by", "10%")}
                    {this.renderTableHeader("update_time", "15%")}
                    {this.renderTableHeader("action", "10%")}
                  </tr>
                </thead>
                <tbody>{content}</tbody>
              </table>
            </div>
          </div>
        </div>

        <div className="filter-block home col-md-12">
          <div className="row" style={{ display: "flex", paddingLeft: "15px", verticalAlign: "middle" }}>
            {this.state.viewAllFlag ? (
              ""
            ) : (
              <div className="pageSize" style={{ verticalAlign: "middle", paddingTop: "2px" }}>
                <PageSizeSelect
                  id="manage-cohort-page-size"
                  value={this.state.pageInfo.pageSize}
                  onChange={(e) => this.handleCohortPageSizeChange(e)}
                  options={[
                    { value: 5, label: "5" },
                    { value: 10, label: "10" },
                    { value: 15, label: "15" },
                    { value: 20, label: "20" },
                  ]}
                />
              </div>
            )}
            <div style={{ marginLeft: "auto", paddingRight: "1rem", paddingTop: "4px" }}>
              <div>
                <PageSummary pageInfo={this.state.pageInfo} mid="true" />
              </div>
            </div>

            <div style={{ paddingRight: "15px", paddingTop: "0px" }}>
              <Paging pageInfo={this.state.pageInfo} onClick={(i) => this.gotoPage(i)} />
            </div>
          </div>
        </div>
      </div>
    );
  }
}

const mapStateToProps = function ({ user }) {
  return {
    user: user.id,
  };
};

export default connect(mapStateToProps)(ManageCohort);
