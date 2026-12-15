#!/usr/bin/env python3
"""Import the Tilda product XML feed into the standalone site's menu JSON.

This script is intentionally read-only with respect to Tilda. Pass a saved
YML/XML feed as its first argument; it only writes data/menu.json.
"""

from __future__ import annotations

import argparse
import html
import json
import re
import xml.etree.ElementTree as ET
from collections import OrderedDict
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parent
MENU_PATH = ROOT / "data" / "menu.json"
CORE_CATEGORIES = [
    "Завтраки", "Салаты и боулы", "Супы", "Горячее", "Паста", "Фастфуд",
    "Закуски", "Десерты", "Кофе", "Чай", "Смузи", "Милкшейки", "Лимонады",
]
CATEGORY_ORDER = CORE_CATEGORIES + [
    "Чайные коктейли", "Коктейли", "Классические коктейли",
    "Яичные блюда", "Каши",
    "Красное вино", "Белое вино", "Розовое вино", "Игристое вино",
    "Безалкогольное вино", "Полуфабрикаты", "Спешл",
]
PORRIDGE_BASES = {"Рисовая каша", "Овсяная каша", "Гречневая каша"}
EGG_BASES = {"Яичница", "Скрэмбл", "Омлет"}
OMELET_ID = "684925594541"

LABELS = [
    "Пищевая ценность на 100 грамм продукта", "Пищевая ценность на 100 г продукта",
    "Страна-производитель", "Сорта винограда", "Сорт винограда", "Страна, регион",
    "Страна/регион", "Условия хранения", "Срок годности", "Способ приготовления",
    "Калорийность", "Аллергены", "Вес порции", "Объем", "Объём", "Крепость",
    "Производитель", "В упаковке", "Год урожая", "Виноград", "Страна", "Регион",
    "Состав", "Сахар", "Жиры", "Белки", "Углеводы", "Вес",
]
LABEL_PATTERN = "|".join(re.escape(label) for label in sorted(LABELS, key=len, reverse=True))
NUMERIC = re.compile(r"[-+]?\d+(?:[,.]\d+)?")


def plain_text(markup: str) -> str:
    markup = html.unescape(markup or "")
    markup = re.sub(r"<\s*br\s*/?\s*>", "\n", markup, flags=re.I)
    markup = re.sub(r"</\s*(?:p|div|li|h[1-6])\s*>", "\n", markup, flags=re.I)
    markup = re.sub(r"<[^>]*>", " ", markup)
    markup = markup.replace("\xa0", " ").replace("&nbsp;", " ")
    return re.sub(r"[\t\r ]+", " ", markup).strip()


def number_from(value: str) -> int | float | None:
    match = NUMERIC.search(value)
    if not match:
        return None
    number = float(match.group().replace(",", "."))
    return int(number) if number.is_integer() else number


def normalize_category(category: str, name: str) -> str:
    if category.startswith("НГ "):
        return "Новогоднее меню"
    if category == "All":
        if re.search(r"торт|пирожн", name, flags=re.I):
            return "Десерты"
        if re.search(r"маринованный ростбиф", name, flags=re.I):
            return "Полуфабрикаты"
        return "Дополнения"
    if category == "Каши и дополнения":
        return "Каши" if name in PORRIDGE_BASES else category
    if category == "Яйца и дополнения":
        return "Яичные блюда" if name in EGG_BASES else category
    return category


def configure_product(item: dict[str, Any], source_category: str) -> None:
    name = item["name"]
    if source_category == "All" and item["category"] == "Дополнения":
        item["hiddenFromMenu"] = True
    elif source_category == "Каши и дополнения":
        if name in PORRIDGE_BASES:
            item["configGroup"] = "porridge"
        else:
            item["hiddenFromMenu"] = True
            item["addonGroup"] = "porridge"
    elif source_category == "Яйца и дополнения":
        if name in EGG_BASES:
            item["configGroup"] = "eggs"
        else:
            item["hiddenFromMenu"] = True
            item["addonGroup"] = "eggs"
    elif source_category == "Модификаторы для горячих блюд":
        item["hiddenFromMenu"] = True
        item["addonGroup"] = "eggs"
        item["modifierFor"] = [OMELET_ID]
        item["optionLabel"] = re.sub(r"^Омлет\s*-\s*-\s*", "", name, flags=re.I).strip() or name


def parse_description(raw: str) -> dict[str, Any]:
    text = plain_text(raw)
    text = re.sub(rf"(?<![,/\n])\s+(?=(?:{LABEL_PATTERN})\s*:)", "\n", text, flags=re.I)
    lines = [line.strip(" \t\n.,;") for line in text.splitlines() if line.strip(" \t\n.,;")]
    composition: list[str] = []
    specs: list[dict[str, str]] = []
    nutrition: dict[str, int | float] = {}
    weight = ""
    volume = ""
    allergens = ""
    basis = ""

    nutrition_fields = {
        "белки": "protein", "жиры": "fat", "углеводы": "carbs",
        "калорийность": "kcal",
    }
    labels = sorted(LABELS, key=len, reverse=True)
    known_labels = {re.sub(r"\s+", " ", label).lower() for label in labels}
    for line in lines:
        # A few descriptions place multiple metadata fields on one line.
        # Do not split compound labels such as “Страна, регион”.
        pieces = re.split(rf"(?<![,/])\s+(?=(?:{LABEL_PATTERN})\s*:)", line, flags=re.I)
        for piece in pieces:
            piece = piece.strip(" \t.,;")
            match = re.match(r"^(.+?)\s*:\s*(.*)$", piece)
            if not match:
                composition.append(piece)
                continue
            label, value = match.group(1).strip(), match.group(2).strip(" \t.,;")
            key = re.sub(r"\s+", " ", label).lower()
            base_key = re.sub(r"\s*\([^)]*\)", "", key).strip()
            if key not in known_labels and base_key not in known_labels:
                composition.append(piece)
                continue
            if key.startswith("пищевая ценность на 100"):
                basis = "на 100 г"
            elif base_key in nutrition_fields:
                amount = number_from(value)
                if amount is not None:
                    nutrition[nutrition_fields[base_key]] = amount
            elif base_key in {"вес", "вес порции"}:
                weight = value
            elif base_key in {"объем", "объём"}:
                volume = value
            elif base_key == "аллергены":
                allergens = value
            elif base_key == "состав":
                composition.append(value)
            elif value:
                # Keep product and wine details as provided by Tilda.
                specs.append({"label": label, "value": value})

    result: dict[str, Any] = {
        "description": " ".join(composition),
        "composition": " ".join(composition),
        "weight": weight,
        "volume": volume,
        "nutrition": nutrition,
        "allergens": allergens,
        "specs": specs,
    }
    if basis and nutrition:
        result["nutritionBasis"] = basis
    return result


def import_feed(feed_path: Path) -> dict[str, Any]:
    document = ET.parse(feed_path).getroot()
    categories = {
        node.attrib["id"]: (node.text or "").strip()
        for node in document.findall(".//shop/categories/category")
    }
    previous = json.loads(MENU_PATH.read_text(encoding="utf-8")) if MENU_PATH.exists() else {}
    old_items = {str(item.get("id")): item for item in previous.get("items", [])}

    items: list[dict[str, Any]] = []
    # Tilda may expose the same offer in both a specific category and “All”.
    # Merge exact name/price duplicates, keeping the richer description/image.
    exact_offers: dict[tuple[str, float], int] = {}
    for offer in document.findall(".//shop/offers/offer"):
        source_category = categories.get(offer.findtext("categoryId", ""), "Другое")
        if source_category.startswith("НГ "):
            continue
        item_id = offer.attrib.get("id", "").strip()
        name = (offer.findtext("name") or "").strip()
        price_text = (offer.findtext("price") or "0").strip()
        if not item_id or not name:
            continue
        price_number = float(price_text)
        price: int | float = int(price_number) if price_number.is_integer() else price_number
        category = normalize_category(source_category, name)
        picture = (offer.findtext("picture") or "").strip()
        if not picture and item_id in old_items:
            picture = old_items[item_id].get("image", "")
        item = {
            "id": item_id,
            "name": name,
            "price": price,
            "image": picture,
            "category": category,
            **parse_description(offer.findtext("description") or ""),
        }
        configure_product(item, source_category)
        duplicate_key = (name.casefold(), price_number)
        if duplicate_key in exact_offers:
            existing_index = exact_offers[duplicate_key]
            existing = items[existing_index]
            source_ids = list(dict.fromkeys(existing.get("sourceIds", [existing["id"]]) + [item_id]))
            # Prefer the source entry that has a fuller description, image, or portion.
            existing_score = sum(bool(existing.get(key)) for key in ("description", "image", "weight", "volume", "nutrition", "allergens"))
            new_score = sum(bool(item.get(key)) for key in ("description", "image", "weight", "volume", "nutrition", "allergens"))
            if new_score > existing_score:
                item["sourceIds"] = source_ids
                for key in ("hiddenFromMenu", "addonGroup", "configGroup", "modifierFor", "optionLabel"):
                    if key in existing:
                        item[key] = existing[key]
                items[existing_index] = item
            else:
                existing["sourceIds"] = source_ids
                for key in ("hiddenFromMenu", "addonGroup", "configGroup", "modifierFor", "optionLabel"):
                    if key in item:
                        existing[key] = item[key]
            continue
        exact_offers[duplicate_key] = len(items)
        items.append(item)

    observed_categories = {item["category"] for item in items if not item.get("hiddenFromMenu")}
    ordered_categories = [category for category in CATEGORY_ORDER if category in observed_categories]
    ordered_categories += sorted(observed_categories - set(ordered_categories), key=str.casefold)
    catalog_date = document.attrib.get("date", "")
    return {"sourceUpdated": catalog_date, "categories": ordered_categories, "items": items}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("feed", type=Path, help="Path to a saved Tilda YML/XML product feed")
    args = parser.parse_args()
    menu = import_feed(args.feed)
    MENU_PATH.write_text(json.dumps(menu, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {len(menu['items'])} products in {len(menu['categories'])} categories to {MENU_PATH}")


if __name__ == "__main__":
    main()
