from io import BytesIO
from typing import Any, cast

from openpyxl import Workbook
from openpyxl.cell import Cell
from openpyxl.styles import Font, PatternFill
from openpyxl.worksheet.worksheet import Worksheet


def build_excel_bytes(material_rows: list[dict[str, Any]], summary_rows: list[dict[str, Any]]) -> bytes:
    workbook = Workbook()
    active_sheet = workbook.active
    if active_sheet is None:
        raise RuntimeError("Workbook has no active sheet")
    materials_sheet = cast(Worksheet, active_sheet)
    materials_sheet.title = "Materials Used"

    headers = [
        "Order Number",
        "Order Name",
        "Customer",
        "Date",
        "Material",
        "Purchase Batch",
        "Original Quantity",
        "Remaining Quantity Before Use",
        "Purchase Price",
        "Unit Cost",
        "Quantity Used",
        "Material Cost",
    ]
    materials_sheet.append(headers)

    header_fill = PatternFill(fill_type="solid", fgColor="FDE7F3")
    header_font = Font(bold=True)
    for cell in materials_sheet[1]:
        cell.fill = header_fill
        cell.font = header_font

    for row in material_rows:
        materials_sheet.append(
            [
                row["order_number"],
                row["order_name"],
                row["customer_name"],
                row["order_date"].strftime("%Y-%m-%d"),
                row["material"],
                row["purchase_batch"],
                row["original_quantity"],
                row["remaining_before_use"],
                row["purchase_price"],
                row["unit_cost"],
                row["quantity_used"],
                row["material_cost"],
            ]
        )

    summary_sheet = workbook.create_sheet("Orders Summary")
    summary_headers = [
        "Order Number",
        "Order Name",
        "Customer",
        "Date",
        "Number of Materials",
        "Total Material Cost",
        "Amount Received",
        "Profit",
    ]
    summary_sheet.append(summary_headers)
    for cell in summary_sheet[1]:
        cell.fill = header_fill
        cell.font = header_font

    for row in summary_rows:
        summary_sheet.append(
            [
                row["order_number"],
                row["order_name"],
                row["customer_name"],
                row["order_date"].strftime("%Y-%m-%d"),
                row["item_count"],
                row["total_material_cost"],
                row["amount_received"],
                row["profit"],
            ]
        )

    for sheet in workbook.worksheets:
        for column in sheet.columns:
            cells = [cell for cell in column if cell.value is not None]
            if not cells:
                continue
            first_cell = cells[0]
            max_length = max(len(str(cell.value)) for cell in cells)
            adjusted_width = min(max_length + 2, 40)
            if isinstance(first_cell, Cell):
                sheet.column_dimensions[first_cell.column_letter].width = adjusted_width

    output = BytesIO()
    workbook.save(output)
    output.seek(0)
    return output.getvalue()
