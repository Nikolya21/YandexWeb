import asyncio
import io
import os
from datetime import datetime

import aiohttp
from aiogram import Bot, Dispatcher, F, types
from aiogram.filters import CommandStart, CommandObject
from aiogram.fsm.context import FSMContext
from aiogram.fsm.state import State, StatesGroup
from aiogram.types import InlineKeyboardButton, InlineKeyboardMarkup
from dotenv import load_dotenv
from PIL import Image

load_dotenv()

BOT_TOKEN = os.getenv("TELEGRAM_BOT_TOKEN")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:8080/api/bot")
BOT_SECRET = os.getenv("BOT_API_SECRET", "super_secret_bot_bridge_key_2026")

bot = Bot(token=BOT_TOKEN)
dp = Dispatcher()


class UploadStates(StatesGroup):
    waiting_for_subject = State()


def auth_headers() -> dict:
    return {"X-Bot-Secret": BOT_SECRET}


@dp.message(CommandStart())
async def cmd_start(message: types.Message, command: CommandObject):
    args = command.args
    # Если перешли по Deep Link с сайта: /start link_...
    if args and args.startswith("link_"):
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{BACKEND_URL}/link",
                json={"code": args, "chatId": message.chat.id},
                headers=auth_headers(),
            ) as resp:
                if resp.status == 200:
                    data = await resp.json()
                    await message.answer(
                        f"✅ Аккаунт <b>{data['username']}</b> успешно привязан!\n\n"
                        "Теперь ты будешь получать сюда уведомления о новых опечатках и жалобах, "
                        "а также можешь просто отправить мне PDF или фото конспекта с пары, чтобы загрузить его на сайт.",
                        parse_mode="HTML",
                    )
                else:
                    await message.answer(
                        "❌ Не удалось привязать аккаунт. Возможно, ссылка устарела — сгенерируйте новую на сайте CampusNode."
                    )
        return

    await message.answer(
        "👋 Привет! Я бот базы знаний <b>CampusNode МФТИ</b>.\n\n"
        "• Чтобы привязать профиль, нажми «Привязать Telegram» на сайте.\n"
        "• Чтобы загрузить конспект с пары — просто отправь мне файл (PDF, DOCX, TEX) или фотографию доски.",
        parse_mode="HTML",
    )


async def ask_subject_for_file(message: types.Message, state: FSMContext, file_bytes: bytes, file_name: str):
    url = f"{BACKEND_URL}/users/{message.chat.id}/subjects"
    print(f"[BOT DEBUG] Запрос к Go: GET {url}, secret={BOT_SECRET[:5]}...")

    async with aiohttp.ClientSession() as session:
        async with session.get(url, headers=auth_headers()) as resp:
            raw_text = await resp.text()
            print(f"[BOT DEBUG] Ответ от Go: status={resp.status}, body={raw_text}")

            if resp.status != 200:
                await message.answer(
                    f"⚠️ Ошибка проверки аккаунта (код {resp.status}): <code>{raw_text}</code>",
                    parse_mode="HTML",
                )
                return

            data = await resp.json()
            subjects = data.get("subjects", [])

    if not subjects:
        await message.answer(
            "📂 У тебя пока нет созданных папок предметов на сайте.\n"
            "Сначала создай папку нужного предмета в каталоге CampusNode, а затем отправь файл сюда."
        )
        return

    await state.update_data(file_bytes=file_bytes, file_name=file_name)
    await state.set_state(UploadStates.waiting_for_subject)

    buttons = [
        [
            InlineKeyboardButton(
                text=f"📘 {s['faculty']} ({s['course']}) — {s['name']}",
                callback_data=f"upload_subj:{s['id']}",
            )
        ]
        for s in subjects
    ]
    keyboard = InlineKeyboardMarkup(inline_keyboard=buttons)

    await message.answer(
        f"📄 Файл <b>{file_name}</b> готов к загрузке!\nВыбери папку предмета, куда его сохранить:",
        reply_markup=keyboard,
        parse_mode="HTML",
    )



@dp.message(F.document)
async def handle_document(message: types.Message, state: FSMContext):
    doc = message.document
    file_info = await bot.get_file(doc.file_id)
    buf = io.BytesIO()
    await bot.download_file(file_info.file_path, buf)
    await ask_subject_for_file(message, state, buf.getvalue(), doc.file_name or "document.pdf")


@dp.message(F.photo)
async def handle_photo(message: types.Message, state: FSMContext):
    # Берем фото в максимальном разрешении и конвертируем в PDF
    photo = message.photo[-1]
    file_info = await bot.get_file(photo.file_id)
    img_buf = io.BytesIO()
    await bot.download_file(file_info.file_path, img_buf)
    img_buf.seek(0)

    image = Image.open(img_buf).convert("RGB")
    pdf_buf = io.BytesIO()
    image.save(pdf_buf, format="PDF")

    timestamp = datetime.now().strftime("%Y-%m-%d_%H-%M")
    file_name = f"lecture_photo_{timestamp}.pdf"
    await ask_subject_for_file(message, state, pdf_buf.getvalue(), file_name)


@dp.callback_query(UploadStates.waiting_for_subject, F.data.startswith("upload_subj:"))
async def process_subject_selection(callback: types.CallbackQuery, state: FSMContext):
    subject_id = callback.data.split(":", 1)[1]
    user_data = await state.get_data()
    file_bytes = user_data.get("file_bytes")
    file_name = user_data.get("file_name")

    if not file_bytes:
        await callback.message.edit_text("❌ Сессия загрузки истекла. Отправьте файл ещё раз.")
        await state.clear()
        return

    form = aiohttp.FormData()
    form.add_field("chatId", str(callback.message.chat.id))
    form.add_field("subjectId", subject_id)
    form.add_field("file", file_bytes, filename=file_name, content_type="application/octet-stream")

    async with aiohttp.ClientSession() as session:
        async with session.post(f"{BACKEND_URL}/upload", data=form, headers=auth_headers()) as resp:
            if resp.status == 201:
                await callback.message.edit_text(
                    f"✅ Конспект <b>{file_name}</b> успешно опубликован на сайте CampusNode!",
                    parse_mode="HTML",
                )
            else:
                await callback.message.edit_text("❌ Ошибка при загрузке файла на сервер.")

    await state.clear()
    await callback.answer()


async def main():
    print("Telegram-бот CampusNode запущен!")
    await dp.start_polling(bot)


if __name__ == "__main__":
    asyncio.run(main())
