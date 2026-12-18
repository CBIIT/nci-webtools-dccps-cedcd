import React, { Component } from "react";
import "./App.css";
import Header from "../Header/Header";
import NavBar from "../NavBar/NavBar";
import ContactBox from "../ContactBox/ContactBox";
import MainContent from "../MainContent/MainContent";
import ScrollToTop from "../ScrollToTop/ScrollToTop";
import SessionModal from "../SessionModal/SessionModal";

class App extends Component {
  constructor(props) {
    super(props);
    this.state = {
      currTab: 0,
      admin: 0,
      resetKey: 0,
    };
  }

  handleClick(i) {
    localStorage.clear();
    this.setState(({ resetKey }) => ({ currTab: i, resetKey: resetKey + 1 }));
  }

  handleAdmin(v) {
    this.setState({ admin: v });
  }
  componentDidMount() {
    this.updateTab();
    window.addEventListener("popstate", this.handlePopState, false);
  }

  componentWillUnmount() {
    window.removeEventListener("popstate", this.handlePopState, false);
    clearTimeout(this.popStateTimer);
    clearTimeout(this.tabTimer);
  }

  handlePopState = () => {
    clearTimeout(this.popStateTimer);
    this.popStateTimer = setTimeout(() => this.updateTab(), 100);
  };

  setTabLater(currTab) {
    clearTimeout(this.tabTimer);
    this.tabTimer = setTimeout(() => this.setState({ currTab }), 100);
  }

  updateTab() {
    let path = window.location.pathname;

    if (path.indexOf("/home") >= 0) {
      this.setTabLater(0);
    } else if (path.indexOf("/select") >= 0) {
      this.setTabLater(1);
    } else if (path.indexOf("/enrollment") >= 0) {
      this.setTabLater(2);
    } else if (path.indexOf("/cancer") >= 0) {
      this.setTabLater(3);
    } else if (path.indexOf("/biospecimen") >= 0) {
      this.setTabLater(4);
    } else if (path.indexOf("/about") >= 0) {
      this.setTabLater(5);
    } else if (path.indexOf("/cohort/questionnaire") >= 0) {
      this.setTabLater(7);
    } else if (path.indexOf("/admin/managecohort") >= 0) {
      this.setTabLater(8);
    } else if (path.indexOf("/admin/manage") >= 0) {
      this.setTabLater(8);
    } else {
      this.setTabLater(0);
    }
  }

  render() {
    let content = <MainContent />;
    return (
      <div>
        <ScrollToTop />
        <Header />
        <SessionModal />
        <div id="mainNavBar">
          <div id="mainNavBar-inner">
            <NavBar currTab={this.state.currTab} showHelp={this.handleHelp} onClick={(i) => this.handleClick(i)} />
          </div>
        </div>
        <div id="cedcd-main-content" className="row">
          <ContactBox />
          <MainContent onClickLink={(i) => this.handleClick(i)} resetKey={this.state.resetKey} />
          <div className="clearFix"></div>
        </div>
      </div>
    );
  }
}

export default App;
