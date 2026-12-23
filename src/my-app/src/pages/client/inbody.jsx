import { Page } from "zmp-ui";
import React, { useEffect, useRef } from "react";
import { useAppContext } from "../../context/AppContext";
import { formatInstantDateVn } from "../../utils/dateHelper";
import InBodyAnalytics from "../../components/inbody/InBodyAnalytics";
import {
  formatMetricValue,
  normalizeInbodyRecord,
} from "../../utils/inbodyAnalytics.mjs";

// Date/ISO -> "DD/MM/YYYY" theo giờ Việt Nam để hiển thị
function formatMeasuredAt(value) {
  return formatInstantDateVn(value);
}

// ============================================================
// Tab 2 - Tiến độ InBody: CHỈ ĐỌC dữ liệu của chính học viên
// ============================================================
export default function ClientInbodyPage() {
  const { clientPortalInBody, currentUser } = useAppContext();
  const scrollRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, []);

  // Sắp xếp lần đo mới nhất trước theo thời điểm đo thực tế
  const records = [...clientPortalInBody].sort((a, b) => {
    const timeA = normalizeInbodyRecord(a)?.timestamp ?? 0;
    const timeB = normalizeInbodyRecord(b)?.timestamp ?? 0;
    return timeB - timeA;
  });

  return (
    <Page className="h-full w-full overflow-hidden bg-slate-100">
      <div
        ref={scrollRef}
        className="app-page-scroll app-bottom-safe h-full w-full overflow-y-auto overflow-x-hidden bg-slate-100"
      >
        {/* Header dính trên */}
        <div className="app-page-header">
          <h1 className="app-page-header__title">Tiến độ InBody</h1>
          <p className="app-page-header__subtitle app-break">
            {currentUser ? currentUser.name : "Học viên"} · Chỉ số do PT cập nhật
          </p>
        </div>

        <div className="px-3 sm:px-4 md:px-8 pt-4 space-y-4">
          {/* Chưa có dữ liệu đo */}
          {records.length === 0 && (
            <div className="app-card p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                Chưa có dữ liệu InBody
              </p>
              <p className="text-xs text-slate-500 mt-1">
                PT sẽ cập nhật chỉ số sau buổi đo đầu tiên của bạn.
              </p>
            </div>
          )}

          {records.length > 0 && (
            <>
              {/* 4 thẻ chỉ số + biểu đồ đường dùng chung với PT */}
              <InBodyAnalytics records={clientPortalInBody} />

              {/* Lịch sử các lần đo nằm dưới biểu đồ */}
              <div>
                <h2 className="app-section-title mb-2">
                  Lịch sử đo ({records.length})
                </h2>
                <div className="space-y-2.5">
                  {records.map((record) => {
                    const normalized = normalizeInbodyRecord(record);
                    const dateText =
                      formatMeasuredAt(record.measuredAt) ||
                      record.date ||
                      "--";
                    return (
                      <div key={record.id} className="app-card p-3.5">
                        <p className="text-sm font-bold text-slate-900">
                          {dateText}
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-center">
                          <div className="min-w-0">
                            <p className="text-[10px] text-slate-500">Cân nặng</p>
                            <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                              {formatMetricValue("weight", normalized?.weight)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] text-slate-500">Tỷ lệ mỡ</p>
                            <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                              {formatMetricValue("bodyFat", normalized?.bodyFat)}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] text-slate-500">Cơ xương</p>
                            <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                              {formatMetricValue(
                                "muscleMass",
                                normalized?.muscleMass
                              )}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-[10px] text-slate-500">BMI</p>
                            <p className="text-xs font-semibold text-slate-800 whitespace-nowrap">
                              {formatMetricValue("bmi", normalized?.bmi)}
                            </p>
                          </div>
                        </div>
                        {record.note && (
                          <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-600 app-break whitespace-pre-line">
                            {record.note}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Page>
  );
}
