sap.ui.define([
    "sap/ui/core/format/DateFormat"
], function (DateFormat) {
    "use strict";

    var oParser = DateFormat.getDateInstance({ pattern: "yyyyMMdd" });

    function formatShortDate(sYyyyMmDd) {
        if (!sYyyyMmDd) {
            return "";
        }
        var sNormalized = String(sYyyyMmDd).replace(/[-\s]/g, "").slice(0, 8);
        var oDate = oParser.parse(sNormalized);
        if (!oDate) {
            return "";
        }
        return DateFormat.getDateInstance({ pattern: "MMM dd" }).format(oDate);
    }

    function formatCleanNumber(sValue) {
        if (sValue === null || sValue === undefined || sValue === "") {
            return "";
        }
        var fValue = parseFloat(String(sValue).trim());
        if (isNaN(fValue)) {
            return sValue;
        }
        return fValue.toLocaleString(undefined, {
            minimumFractionDigits: 0,
            maximumFractionDigits: 20
        });
    }

    return {

        formatDateRange: function (sStart, sEnd) {
            var sStartText = formatShortDate(sStart);
            var sEndText = formatShortDate(sEnd);
            if (sStartText && sEndText) {
                return sStartText + " - " + sEndText;
            }
            return sStartText || sEndText || "";
        },

        formatCleanNumber: formatCleanNumber,

        formatPercent: function (sValue) {
            var sFormatted = formatCleanNumber(sValue);
            return sFormatted ? sFormatted + "%" : "";
        }
    };
});
