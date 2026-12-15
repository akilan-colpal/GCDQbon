sap.ui.define([
    "sap/ui/core/UIComponent",
    "sap/ui/model/json/JSONModel",
    "sap/m/BusyDialog",
    "sap/m/IllustratedMessage",
    "sap/m/MessageToast",
    "gcdqbon/model/models"
], function (UIComponent, JSONModel, BusyDialog, IllustratedMessage, MessageToast, models) {
    "use strict";

    return UIComponent.extend("gcdqbon.Component", {

        metadata: {
            manifest: "json",
            interfaces: ["sap.ui.core.IAsyncContentCreation"]
        },

        init: function () {
            UIComponent.prototype.init.apply(this, arguments);

            this.setModel(models.createDeviceModel(), "device");

            var oUserDataModel = new JSONModel({
                email: "",
                userId: "",
                userGlobalId: "",
                isHR: false,
                isMgr: false,
                displayName: "",
                initials: "",
                title: "",
                accessDeniedMessage: ""
            });
            this.setModel(oUserDataModel, "mUserDataModel");

            this.setModel(new JSONModel({
                availableYears: [],
                treeHierarchy: [],
                selectedEmployeeName: "",
                quarterCards: [],
                ytdAmount: "0",
                currency: "",
                searchCriteria: {
                    globalId: "",
                    year: ""
                }
            }), "mQuartersModel");

            this.setModel(new JSONModel({
                data: {},
                searchCriteria: {
                    globalId: "",
                    year: "",
                    quarter: ""
                }
            }), "mDetailModel");

            this.getUserInfo();
        },

        _setShellIdentity: function (sUserId, sEmail) {
            var oUserDataModel = this.getModel("mUserDataModel");
            var sDisplayName = oUserDataModel.getProperty("/displayName");
            if (!sDisplayName) {
                sDisplayName = sUserId || sEmail || "";
                oUserDataModel.setProperty("/displayName", sDisplayName);
            }
            var sInitials = oUserDataModel.getProperty("/initials");
            if (!sInitials) {
                sInitials = String(sDisplayName || sUserId || "?").charAt(0).toUpperCase();
                oUserDataModel.setProperty("/initials", sInitials);
            }
            if (!oUserDataModel.getProperty("/title")) {
                if (oUserDataModel.getProperty("/isHR")) {
                    oUserDataModel.setProperty("/title", "HR Business Partner");
                } else if (oUserDataModel.getProperty("/isMgr")) {
                    oUserDataModel.setProperty("/title", "Manager");
                }
            }
        },

        getUserInfo: async function () {
            this._oBusyDialog = new BusyDialog({
                title: "Loading...",
                text: "Please Wait"
            });
            this._oBusyDialog.open();

            var oRoot = this.getRootControl();
            if (oRoot) {
                oRoot.setBusyIndicatorDelay(0);
                oRoot.setBusy(true);
            }

            var oBtpModel = new JSONModel();
            var sEmail;
            try {
                await this.getModel().metadataLoaded(true);
                await oBtpModel.loadData("./userapi/attributes");
                var oData = oBtpModel.getData();
                sEmail = (oData.email || oData.name || "").trim();
            } catch {
                this.getIllustratedMessage("Could not verify user access.");
                return;
            } finally {
                oBtpModel.destroy();
                if (oRoot) {
                    oRoot.setBusy(false);
                }
            }
            if (!sEmail) {
                this.getIllustratedMessage("Could not verify user identity.");
                return;
            }
            this.fnGetUserAccess(sEmail);
        },

        fnGetUserAccess: function (sEmail) {
            var oODataModel = this.getModel();
            var oUserDataModel = this.getModel("mUserDataModel");

            oODataModel.read("/ZI_QBON_USER_ACCESS", {
                success: function (oData) {
                    var oAccess = oData && (oData.results ? oData.results[0] : oData);

                    if (!oAccess || !oAccess.userId) {
                        this.getIllustratedMessage("Could not resolve user access from backend.");
                        return;
                    }

                    var sUserId = oAccess.userId;
                    var sUserGlobalId = oAccess.userGlobalId || sUserId;
                    var bIsHR = String(oAccess.isHR).toUpperCase() === "Y";
                    var bIsMgr = String(oAccess.isMgr).toUpperCase() === "Y";

                    // backend values
                    var sDisplayName = [oAccess.firstName, oAccess.lastName].filter(Boolean).join(" ");
                    var sInitials = [oAccess.firstName, oAccess.lastName]
                        .filter(Boolean)
                        .map(function (s) { return s.charAt(0).toUpperCase(); })
                        .join("");

                    oUserDataModel.setProperty("/email", sEmail);
                    oUserDataModel.setProperty("/userId", sUserId);
                    oUserDataModel.setProperty("/userGlobalId", sUserGlobalId);
                    oUserDataModel.setProperty("/isHR", bIsHR);
                    oUserDataModel.setProperty("/isMgr", bIsMgr);
                    if (sDisplayName) {
                        oUserDataModel.setProperty("/displayName", sDisplayName);
                    }
                    if (sInitials) {
                        oUserDataModel.setProperty("/initials", sInitials);
                    }
                    if (oAccess.title) {
                        oUserDataModel.setProperty("/title", oAccess.title);
                    }

                    this._setShellIdentity(sUserId, sEmail);
                    this.fnCloseBusyDialog();
                    this.getRouter().initialize();
                }.bind(this),
                error: function () {
                    this.getIllustratedMessage("Failed to fetch user access from the backend.");
                }.bind(this)
            });
        },

        getIllustratedMessage: function (sErrorMessage) {
            this.fnCloseBusyDialog();
            if (sErrorMessage) {
                MessageToast.show(sErrorMessage);
            }
            var oLang = this.getModel("i18n").getResourceBundle();
            var oMessage = new IllustratedMessage({
                title: oLang.getText("ACCESS_DENIED_TITLE"),
                description: oLang.getText("ACCESS_DENIED_DESCRIPTION"),
                illustrationType: "sapIllus-ErrorScreen"
            });
            oMessage.placeAt("content", "only");
        },

        fnCloseBusyDialog: function () {
            if (this._oBusyDialog) {
                this._oBusyDialog.close();
            }
        }
    });
});
