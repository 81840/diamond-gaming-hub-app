import type { TableHTMLAttributes } from "react";

type TableProps = TableHTMLAttributes<HTMLTableElement>;

export function Table({ className = "", ...props }: TableProps) {
  return (
    <div className="admin-table-wrap w-full overflow-x-auto rounded-[14px]">
      <table
        className={`admin-table w-full min-w-[640px] border-collapse text-start text-sm ${className}`}
        {...props}
      />
    </div>
  );
}
