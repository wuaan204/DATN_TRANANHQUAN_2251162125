// Kích thước khung logo dùng chung: nhỏ (header), vừa (sidebar), lớn (đăng nhập)
const SIZE_CLASSES = {
  sm: "h-8 w-8 rounded-lg",
  md: "h-9 w-9 rounded-xl",
  lg: "h-12 w-12 rounded-2xl",
};

// Kích thước biểu tượng tạ tay bên trong khung logo
const ICON_CLASSES = {
  sm: "h-5 w-5",
  md: "h-5 w-5",
  lg: "h-6 w-6",
};

// Logo thương hiệu dùng chung cho trang Đăng nhập và Sidebar Dashboard.
// Khung xanh dương bg-blue-600 + biểu tượng tạ tay trắng vẽ bằng SVG nội tuyến
// để hình khối, nét vẽ và màu sắc giống hệt nhau ở mọi nơi.
export default function BrandLogo({ size = "md", className = "" }) {
  const sizeClass = SIZE_CLASSES[size] || SIZE_CLASSES.md;
  const iconClass = ICON_CLASSES[size] || ICON_CLASSES.md;

  return (
    <div
      className={`flex shrink-0 items-center justify-center bg-blue-600 text-white ${sizeClass} ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={iconClass}
        aria-hidden="true"
        focusable="false"
      >
        {/* Thanh tạ ngang */}
        <path d="M6.5 12h11" />
        {/* Hai bánh tạ trong */}
        <path d="M6.5 6.5v11" />
        <path d="M17.5 6.5v11" />
        {/* Hai bánh tạ ngoài */}
        <path d="M3 9.5v5" />
        <path d="M21 9.5v5" />
      </svg>
    </div>
  );
}
