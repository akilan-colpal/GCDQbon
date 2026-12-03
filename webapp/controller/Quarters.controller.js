sap.ui.define([
    "sap/ui/core/mvc/Controller",
    "sap/ui/model/Filter",
    "sap/ui/model/FilterOperator",
    "sap/m/MessageBox",
    "adobeform/model/formatter"
], function (Controller, Filter, FilterOperator, MessageBox, formatter) {
    "use strict";

    return Controller.extend("adobeform.controller.Quarters", {

        formatter: formatter,

        onInit: function () {
            this.getOwnerComponent().getRouter().getRoute("RouteQuarters").attachPatternMatched(this.onRouteMatched, this);
        },

        onFlexColStateChange: function (oEvent) {
            var bIsPhone = oEvent.getParameter("isPhone");
            var oDetailModel = this.getOwnerComponent().getModel("mDetailModel");
            var bDetailOpen = !!(oDetailModel && oDetailModel.getProperty("/data/global_id"));
            if (bDetailOpen) {
                return;
            }
            this.byId("fcl").setLayout(!bIsPhone && window.innerWidth > 900 ? "TwoColumnsMidExpanded" : "OneColumn");
        },

        onRouteMatched: function () {
            var oQuartersModel = this.getOwnerComponent().getModel("mQuartersModel");
            var sYear = oQuartersModel && oQuartersModel.getProperty("/searchCriteria/year");
            var aCards = (oQuartersModel && oQuartersModel.getProperty("/quarterCards")) || [];
            if (!sYear || aCards.length === 0) {
                this.getOwnerComponent().getRouter().navTo("RouteStart", {}, true);
                return;
            }
            this.onCloseDetail();
            this.byId("fcl").setLayout(window.innerWidth > 900 ? "TwoColumnsMidExpanded" : "OneColumn");
        },

        onBack: function () {
            this.onCloseDetail();
            this.getOwnerComponent().getRouter().navTo("RouteStart");
        },

        onSelectQuarter: function (oEvent) {
            var oQuarter = oEvent.getParameter("listItem").getBindingContext("mQuartersModel").getObject();
            var oLang = this.getView().getModel("i18n").getResourceBundle();

            var oQuartersModel = this.getOwnerComponent().getModel("mQuartersModel");
            var oDetailModel = this.getOwnerComponent().getModel("mDetailModel");
            var oCriteria = oQuartersModel.getProperty("/searchCriteria");

            oDetailModel.setProperty("/searchCriteria", {
                globalId: oCriteria.globalId,
                year: oCriteria.year,
                quarter: oQuarter.quarter
            });

            var sCurrency = oQuarter.statement.currency || "";
            var aPlans = (oQuarter.statement.plans || []).map(function (oPlan) {
                return Object.assign({}, oPlan, {
                    periodDays: oPlan.periodDays || formatter.formatDateRange(oPlan.segmentStart, oPlan.segmentEnd),
                    showCalc: false,
                    kpis: (oPlan.kpis || []).map(function (oKpi) {
                        return Object.assign({}, oKpi, this._buildKpiChartData(oKpi, sCurrency, oLang));
                    }.bind(this))
                });
            }.bind(this));

            oDetailModel.setProperty("/data", Object.assign({}, oQuarter.statement, {
                showCalc: false,
                plans: aPlans
            }));

            var oFcl = this.byId("fcl");
            oFcl.setLayout("TwoColumnsMidExpanded");
            oFcl.toMidColumnPage(this.byId("detailPage"), "slide");
        },

        onCloseDetail: function () {
            var oList = this.byId("quarterList");
            if (oList) {
                oList.removeSelections(true);
            }
            var oFcl = this.byId("fcl");
            if (oFcl) {
                oFcl.backToTopMidColumn();
                if (window.innerWidth <= 900) {
                    oFcl.setLayout("OneColumn");
                }
            }
            var oDetailPage = this.byId("detailPage");
            if (oDetailPage && oDetailPage.scrollTo) {
                oDetailPage.scrollTo(0, 0);
            }
            var oDetailModel = this.getOwnerComponent().getModel("mDetailModel");
            if (oDetailModel) {
                oDetailModel.setProperty("/data", {});
            }
        },

        // =======================================================
        // CHART DATA
        // =======================================================
        _buildKpiChartData: function (oKpi, sCurrency, oLang) {
            var aRawPoints = [
                { val: parseFloat(oKpi.kpiResThreshold), y: parseFloat(oKpi.kpiThresholdPercent) },
                { val: parseFloat(oKpi.kpiResTarget), y: 100 },
                { val: parseFloat(oKpi.kpiResAchievement), y: parseFloat(oKpi.kpiPayoutPercent) },
                { val: parseFloat(oKpi.kpiResMaxPayout), y: parseFloat(oKpi.kpiMaxPayoutPercent) }
            ].filter(function (oPoint) {
                return !isNaN(oPoint.val) && !isNaN(oPoint.y);
            }).sort(function (a, b) {
                return a.val - b.val;
            });

            if (aRawPoints.length > 0 && aRawPoints[0].y > 0) {
                aRawPoints.unshift({ val: 0, y: 0 });
            }

            var aPoints = aRawPoints.map(function (oPoint) {
                return {
                    label: oPoint.val === 0 ? "0" : formatter.formatCleanNumber(oPoint.val),
                    payoutPercent: oPoint.y
                };
            });

            var sAchievementLabel = formatter.formatCleanNumber(oKpi.kpiResAchievement);

            return {
                chartPoints: aPoints,
                vizProperties: {
                    title: { visible: false },
                    legend: { visible: false },
                    categoryAxis: {
                        title: {
                            visible: true,
                            text: sCurrency
                                ? oLang.getText("KPI_RESULT") + " (" + sCurrency + ")"
                                : oLang.getText("KPI_RESULT")
                        },
                        label: {
                            visible: true,
                            hideSubLevels: false,
                            style: { fontSize: "11px" }
                        }
                    },
                    valueAxis: {
                        title: { visible: true, text: oLang.getText("PAYOUT_PERCENT") }
                    },
                    plotArea: {
                        colorPalette: ["#ABC2DB"],
                        dataLabel: { visible: false },
                        marker: { visible: true, size: 5 },
                        dataPointStyle: sAchievementLabel ? {
                            rules: [{
                                dataContext: { "KPI result": sAchievementLabel },
                                properties: { color: "#0068FF", size: 10 },
                                displayName: oLang.getText("ACHIEVEMENT")
                            }],
                            others: {
                                properties: { color: "#ABC2DB" },
                                displayName: oLang.getText("PAYOUT_PERCENT")
                            }
                        } : {}
                    },
                    interaction: {
                        selectability: { mode: "none" }
                    },
                    tooltip: { visible: true }
                }
            };
        },

        // =======================================================
        // PDF GENERATION
        // =======================================================
        onGeneratePress: function () {
            var oView = this.getView();
            var oDetailModel = this.getOwnerComponent().getModel("mDetailModel");
            var oCriteria = oDetailModel.getProperty("/searchCriteria");
            var sGlobalId = oCriteria.globalId;
            var sYear = oCriteria.year;
            var sQuarter = oCriteria.quarter;

            var oAppSettings = this.getOwnerComponent().getModel("appSettings");
            var sPdfLanguage = (oAppSettings && oAppSettings.getProperty("/language")) || "en";

            var aFilters = [
                new Filter("global_id", FilterOperator.EQ, sGlobalId),
                new Filter("bonusYear", FilterOperator.EQ, sYear),
                new Filter("bonusQuarter", FilterOperator.EQ, sQuarter),
                new Filter("generatePdfRequest", FilterOperator.EQ, sPdfLanguage)
            ];

            var oODataModel = this.getOwnerComponent().getModel();

            oView.setBusy(true);
            oODataModel.read("/ZI_QBON_DD", {
                filters: aFilters,
                success: function (oData) {
                    oView.setBusy(false);

                    if (oData.results && oData.results.length > 0 && oData.results[0].PdfContent) {
                        try {
                            var sBase64 = oData.results[0].PdfContent;
                            var sCleanBase64 = sBase64.replace(/\s/g, "");
                            var sBinaryString = window.atob(sCleanBase64);
                            var iBinaryLen = sBinaryString.length;
                            var aBytes = new Uint8Array(iBinaryLen);

                            for (var i = 0; i < iBinaryLen; i++) {
                                aBytes[i] = sBinaryString.charCodeAt(i);
                            }

                            var oBlob = new Blob([aBytes], { type: "application/pdf" });
                            var sBlobUrl = URL.createObjectURL(oBlob);
                            var oLink = document.createElement("a");
                            oLink.href = sBlobUrl;
                            oLink.download = "Bonus_" + sYear + "_" + sQuarter + "_" + sGlobalId + ".pdf";
                            document.body.appendChild(oLink);
                            oLink.click();
                            document.body.removeChild(oLink);
                            setTimeout(function () {
                                URL.revokeObjectURL(sBlobUrl);
                            }, 1000);
                        } catch (e) {
                            MessageBox.error("An error occurred while generating the PDF file locally.");
                        }
                    } else {
                        MessageBox.error("No PDF data returned from the backend.");
                    }
                },
                error: function () {
                    oView.setBusy(false);
                    MessageBox.error("Failed to fetch the PDF from the backend.");
                }
            });
        }
    });
});
