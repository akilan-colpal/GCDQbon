sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/json/JSONModel",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageBox",
    "sap/m/BusyDialog",
    "adobeform/controller/HRValueHelpHandler.controller",
    "adobeform/controller/EmployeeValueHelpHandler.controller",
    "adobeform/model/formatter"
], function (Controller, JSONModel, Filter, FilterOperator, MessageBox, BusyDialog, HRValueHelpHandler, EmployeeValueHelpHandler, formatter) {
    "use strict";

    return Controller.extend("adobeform.controller.Start", {

        onInit: function () {
            var oQuartersModel = this.getOwnerComponent().getModel("mQuartersModel");

            this.oValueHelpHandler = new HRValueHelpHandler(this);
            this.oEmployeeTreeHandler = new EmployeeValueHelpHandler(this);

            var oUserDataModel = this.getOwnerComponent().getModel("mUserDataModel");
            var bIsHR = oUserDataModel.getProperty("/isHR");
            var bIsMgr = oUserDataModel.getProperty("/isMgr");

            if (bIsMgr && !bIsHR) {
                this._preloadTreeData();
            } else {
                var sEmpId = oUserDataModel.getProperty("/userId");
                var sDisplayName = oUserDataModel.getProperty("/displayName");
                oQuartersModel.setProperty("/selectedEmployeeName", this._formatEmployeeLabel(sDisplayName, sEmpId));
                oQuartersModel.setProperty("/searchCriteria/globalId", sEmpId);
                this._loadDropdownData(sEmpId);
            }
        },

        _formatEmployeeLabel: function (sName, sId) {
            if (sName && sName !== sId) {
                return sName + " (" + sId + ")";
            }
            return sId || "";
        },

        // =======================================================
        // SUCCESSFACTORS HELPERS
        // =======================================================
        _fetchSFData: function (sPath, oUrlParams) {
            var oSFModel = this.getOwnerComponent().getModel("mSuccessFactorsModel");
            return new Promise(function (resolve, reject) {
                oSFModel.read(sPath, {
                    urlParameters: oUrlParams,
                    success: function (oData) { resolve(oData); },
                    error: function (oError) { reject(oError); }
                });
            });
        },

        _mapTreeNode: function (oUser) {
            var aReports = (oUser.directReports && oUser.directReports.results) ? oUser.directReports.results : [];
            return {
                empid: oUser.userId,
                firstname: oUser.firstName,
                lastname: oUser.lastName,
                nodes: aReports.map(this._mapTreeNode.bind(this))
            };
        },

        // =======================================================
        // TREE DATA LOAD
        // =======================================================
        _preloadTreeData: async function () {
            var oView = this.getView();
            var oViewModel = this.getOwnerComponent().getModel("mQuartersModel");
            var oUserDataModel = this.getOwnerComponent().getModel("mUserDataModel");
            var sRootEmpId = oUserDataModel.getProperty("/userId");

            oViewModel.setProperty("/selectedEmployeeName", this._formatEmployeeLabel(oUserDataModel.getProperty("/displayName"), sRootEmpId));
            oViewModel.setProperty("/searchCriteria/globalId", sRootEmpId);

            try {
                var oUserData = await this._fetchSFData("/User('" + sRootEmpId + "')", {
                    "$select": "userId,firstName,lastName,directReports/userId,directReports/firstName,directReports/lastName,directReports/directReports/userId,directReports/directReports/firstName,directReports/directReports/lastName,directReports/directReports/directReports/userId,directReports/directReports/directReports/firstName,directReports/directReports/directReports/lastName",
                    "$expand": "directReports,directReports/directReports,directReports/directReports/directReports"
                });

                var oUserNode = this._mapTreeNode(oUserData);

                var sRootName = [oUserData.firstName, oUserData.lastName].filter(Boolean).join(" ");
                if (sRootName) {
                    oViewModel.setProperty("/selectedEmployeeName", this._formatEmployeeLabel(sRootName, sRootEmpId));
                }
                oViewModel.setProperty("/treeHierarchy", [oUserNode]);
                this._loadDropdownData(sRootEmpId);
            } catch (oError) {
                console.error("Tree Load Error:", oError);
                MessageBox.error("Failed to load employee hierarchy.");
            } finally {
                oView.setBusy(false);
            }
        },

        // =======================================================
        // EMPLOYEE VALUE HELP DIALOG
        // =======================================================
        onEmployeeValueHelp: function (oEvent) {
            var oUserDataModel = this.getOwnerComponent().getModel("mUserDataModel");
            if (oUserDataModel.getProperty("/isHR")) {
                this.onHREmployeeValueHelp(oEvent);
            } else if (oUserDataModel.getProperty("/isMgr")) {
                this.onEmployeeTreeValueHelp(oEvent);
            }
        },

        _selectEmployee: function (sSelectedId, sLabel) {
            var oViewModel = this.getOwnerComponent().getModel("mQuartersModel");
            oViewModel.setProperty("/selectedEmployeeName", sLabel || sSelectedId);
            oViewModel.setProperty("/searchCriteria/globalId", sSelectedId);
            this.byId("bonusYearInput").setSelectedKey("");
            this._loadDropdownData(sSelectedId);
        },

        onEmployeeTreeValueHelp: function (oEvent) {
            this.oEmployeeTreeHandler.openTreeDialog(oEvent, function (sSelectedId, oInputBox, sLabel) {
                this._selectEmployee(sSelectedId, sLabel);
            }.bind(this));
        },

        // =======================================================
        // HR MULTI-INPUT VALUE HELP
        // =======================================================
        onHREmployeeValueHelp: function (oEvent) {
            var oConfig = {
                entitySet: "User",
                key: "userId",
                description: "lastName",
                parameters: {
                    "select": "userId,firstName,lastName"
                },
                columns: [
                    { label: "Employee ID", template: "userId" },
                    { label: "First Name", template: "firstName" },
                    { label: "Last Name", template: "lastName" }
                ],
                title: this.getView().getModel("i18n").getResourceBundle().getText("SEARCH_AND_SELECT_EMPLOYEE"),
                aFilters: [],
                aSorters: []
            };

            this.oValueHelpHandler.openValueHelpDialog(oEvent, oConfig, "mSuccessFactorsModel", function (aSelectedTokens) {
                if (aSelectedTokens && aSelectedTokens.length > 0) {
                    var oToken = aSelectedTokens[0];
                    var sId = oToken.getKey();
                    var oRow = oToken.data("row");
                    var sName = oRow ? [oRow.firstName, oRow.lastName].filter(Boolean).join(" ") : "";
                    this._selectEmployee(sId, this._formatEmployeeLabel(sName, sId));
                }
            }.bind(this));
        },

        _openBusyDialog: function () {
            if (!this._oBusyDialog) {
                this._oBusyDialog = new BusyDialog({
                    title: "Loading...",
                    text: "Please Wait"
                });
            }
            this._oBusyDialog.open();
        },

        _closeBusyDialog: function () {
            if (this._oBusyDialog) {
                this._oBusyDialog.close();
            }
        },

        onExit: function () {
            if (this._oBusyDialog) {
                this._oBusyDialog.destroy();
                this._oBusyDialog = null;
            }
        },

        // =======================================================
        // LOAD DROPDOWNS
        // =======================================================
        _loadDropdownData: function (sEmployeeId) {
            var oView = this.getView();
            var oViewModel = this.getOwnerComponent().getModel("mQuartersModel");
            var oSFModel = this.getOwnerComponent().getModel("mSuccessFactorsModel");

            oViewModel.setProperty("/quarterCards", []);
            oViewModel.setProperty("/ytdAmount", "0");
            this._openBusyDialog();
            oViewModel.setProperty("/searchCriteria", {
                globalId: sEmployeeId,
                year: ""
            });
            var oDetailModel = this.getOwnerComponent().getModel("mDetailModel");
            oDetailModel.setProperty("/data", {});
            oDetailModel.setProperty("/searchCriteria", {
                globalId: sEmployeeId,
                year: "",
                quarter: ""
            });
            this.byId("bonusYearInput").setSelectedKey("");

            var aFilters = [
                new Filter("externalCode", FilterOperator.EQ, sEmployeeId)
            ];
            oSFModel.read("/cust_VarPayEmpHistData", {
                filters: aFilters,
                urlParameters: {
                    "fromDate": "1900-01-01",
                    "toDate": "9999-12-31",
                    "$select": "cust_VarPayTemplateName",
                    "$orderby": "cust_VarPayTemplateName desc"
                },
                success: function (oData) {
                    var aResults = oData.results || [];
                    var aYears = [];

                    aResults.forEach(function (item) {
                        var sTemplateName = item.cust_VarPayTemplateName;
                        var aMatch = sTemplateName && sTemplateName.match(/(\d{4})\s+Q[1-4]/i);
                        if (aMatch) {
                            var sYear = aMatch[1];
                            if (parseInt(sYear, 10) >= 2025 &&
                                !aYears.some(function (y) { return y.year === sYear; })) {
                                aYears.push({ year: sYear });
                            }
                        }
                    });

                    aYears.sort(function (a, b) {
                        return a.year.localeCompare(b.year);
                    });

                    oViewModel.setProperty("/availableYears", aYears);
                    this._closeBusyDialog();

                    if (aYears.length > 0) {
                        var sLatestYear = aYears[aYears.length - 1].year;

                        this.byId("bonusYearInput").setSelectedKey(sLatestYear);
                        oViewModel.setProperty("/searchCriteria/year", sLatestYear);
                    } else {
                        this.byId("bonusYearInput").setSelectedKey("");
                        var sEmployeeLabel = oViewModel.getProperty("/selectedEmployeeName") || sEmployeeId;
                        MessageBox.warning("No statements found for " + sEmployeeLabel);
                        oView.setBusy(false);
                    }
                }.bind(this),
                error: function () {
                    oView.setBusy(false);
                    this._closeBusyDialog();
                }.bind(this)
            });
        },

        // =======================================================
        // YEAR DROPDOWN
        // =======================================================
        onYearChange: function (oEvent) {
            var oViewModel = this.getOwnerComponent().getModel("mQuartersModel");
            var oSelectedItem = oEvent.getParameter("selectedItem");
            if (!oSelectedItem) {
                return;
            }
            oViewModel.setProperty("/searchCriteria/year", oSelectedItem.getKey());
            oViewModel.setProperty("/quarterCards", []);
            oViewModel.setProperty("/ytdAmount", "0");
        },

        // =======================================================
        // STATEMENT SEARCH
        // =======================================================
        onContinue: async function () {
            var oView = this.getView();
            var oViewModel = this.getOwnerComponent().getModel("mQuartersModel");
            var sGlobalId = oViewModel.getProperty("/searchCriteria/globalId") || "";
            var sYear = this.byId("bonusYearInput").getSelectedKey();
            var oODataModel = this.getOwnerComponent().getModel();

            if (!sGlobalId || !sYear) {
                return;
            }

            oView.setBusy(true);

            try {
                var oYearRow = await new Promise(function (resolve) {
                    oODataModel.read("/ZI_QBON_YEAR_DD", {
                        filters: [
                            new Filter("global_id", FilterOperator.EQ, sGlobalId),
                            new Filter("bonusYear", FilterOperator.EQ, sYear)
                        ],
                        urlParameters: { "$expand": "to_Quarters/to_Plans/to_KPIs" },
                        success: function (oData) {
                            resolve((oData && oData.results && oData.results[0]) || {});
                        },
                        error: function () {
                            resolve({});
                        }
                    });
                });

                var sYtdAmount = oYearRow.totalBonusYTD || "0";
                var sCurrency = oYearRow.currency || "";
                var aQtrRows = (oYearRow.to_Quarters && oYearRow.to_Quarters.results) || [];

                var aCards = aQtrRows.map(function (oQtr) {
                    var aPlans = ((oQtr.to_Plans && oQtr.to_Plans.results) || []).map(function (oPlan) {
                        return Object.assign({}, oPlan, {
                            periodDays: formatter.formatDateRange(oPlan.segmentStart, oPlan.segmentEnd),
                            kpis: (oPlan.to_KPIs && oPlan.to_KPIs.results) || []
                        });
                    }).sort(function (a, b) {
                        return (a.segmentStart || "").localeCompare(b.segmentStart || "");
                    });

                    var sPeriodDays = formatter.formatDateRange(oQtr.periodStart, oQtr.periodEnd);
                    if (!sPeriodDays && aPlans.length > 0) {
                        sPeriodDays = formatter.formatDateRange(
                            aPlans[0].segmentStart,
                            aPlans[aPlans.length - 1].segmentEnd
                        );
                    }

                    return {
                        quarter: oQtr.bonusQuarter,
                        periodDays: sPeriodDays,
                        totalQuarterAward: oQtr.totalQuarterAward || "0",
                        currency: sCurrency,
                        statement: Object.assign({}, oQtr, {
                            currency: sCurrency,
                            plans: aPlans
                        })
                    };
                }).sort(function (a, b) {
                    return a.quarter.localeCompare(b.quarter);
                });

                oViewModel.setProperty("/searchCriteria/year", sYear);
                oViewModel.setProperty("/quarterCards", aCards);
                oViewModel.setProperty("/ytdAmount", sYtdAmount);
                oViewModel.setProperty("/currency", sCurrency);
                this.getOwnerComponent().getRouter().navTo("RouteQuarters");
            } finally {
                oView.setBusy(false);
            }
        }
    });
});
