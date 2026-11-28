"""Общие помощники для списков: пагинация, сортировка по белому списку, построение WHERE."""
from dataclasses import dataclass, field

from flask import request

from .errors import bad_request

MAX_PER_PAGE = 100


@dataclass
class ListParams:
    page: int
    per_page: int
    sort_sql: str
    sort: str
    order: str

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.per_page


def _int_arg(name: str, default: int, lo: int, hi: int) -> int:
    raw = request.args.get(name)
    if raw in (None, ""):
        return default
    try:
        val = int(raw)
    except ValueError:
        raise bad_request(f"«{name}» параметрі бүтін сан болуы керек")
    if not lo <= val <= hi:
        raise bad_request(f"«{name}» параметрі {lo}..{hi} аралығында болуы керек")
    return val


def parse_list_params(sortable: dict[str, str], default_sort: str, default_order: str = "desc",
                      default_per_page: int = 20) -> ListParams:
    """sortable: {имя_из_запроса: SQL-выражение}. Неизвестное поле → 400.

    Имя колонки никогда не подставляется из запроса напрямую — только из словаря,
    поэтому через сортировку невозможно внедрить SQL.
    """
    page = _int_arg("page", 1, 1, 100000)
    per_page = _int_arg("per_page", default_per_page, 1, MAX_PER_PAGE)
    sort = request.args.get("sort", default_sort)
    if sort not in sortable:
        raise bad_request(f"Сұрыптау өрісі қате. Рұқсат етілгені: {', '.join(sortable)}")
    order = request.args.get("order", default_order).lower()
    if order not in ("asc", "desc"):
        raise bad_request("«order» параметрі asc немесе desc болуы керек")
    return ListParams(page, per_page, sortable[sort], sort, order)


@dataclass
class Where:
    parts: list[str] = field(default_factory=list)
    params: list = field(default_factory=list)

    def add(self, sql: str, *params):
        self.parts.append(sql)
        self.params.extend(params)

    @property
    def sql(self) -> str:
        return (" WHERE " + " AND ".join(self.parts)) if self.parts else ""


def paginate(db, select_sql: str, from_sql: str, where: Where, lp: ListParams) -> dict:
    total = db.scalar(f"SELECT COUNT(*) AS c {from_sql}{where.sql}", where.params)
    rows = db.query(
        f"{select_sql} {from_sql}{where.sql} ORDER BY {lp.sort_sql} {lp.order.upper()}, 1 DESC LIMIT ? OFFSET ?",
        [*where.params, lp.per_page, lp.offset],
    )
    pages = (total + lp.per_page - 1) // lp.per_page if total else 0
    return {
        "items": rows,
        "meta": {"page": lp.page, "per_page": lp.per_page, "total": total, "pages": pages,
                 "sort": lp.sort, "order": lp.order},
    }


def like(value: str) -> str:
    """Экранирует спецсимволы LIKE и приводит к нижнему регистру (для поля search_text)."""
    v = value.lower().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{v}%"
