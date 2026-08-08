import json
import subprocess
import telegram
from telegram.ext import Updater, CommandHandler, MessageHandler, Filters

# --- Ładowanie Konfiguracji ---
def load_config():
    with open('config.json', 'r') as f:
        return json.load(f)

config = load_config()
CHAT_ID = config['telegram_chat_id']

# --- Funkcje Logiczne Agenta ---
def start(update, context):
    if str(update.message.chat_id) == str(CHAT_ID):
        context.bot.send_message(chat_id=update.effective_chat.id, text="Agent Claw gotowy. Oczekuję na polecenia w piaskownicy OpenClaw.")

def execute_command(update, context):
    if str(update.message.chat_id) != str(CHAT_ID):
        return # Ignoruj wiadomości od nieautoryzowanych użytkowników

    command = update.message.text
    context.bot.send_message(chat_id=update.effective_chat.id, text=f"Otrzymano polecenie: {command}\nUruchamiam...")

    try:
        # Używamy shell=True dla prostoty, w piaskownicy jest to akceptowalne
        result = subprocess.run(command, shell=True, capture_output=True, text=True, timeout=300)
        
        stdout = result.stdout if result.stdout else "<brak stdout>"
        stderr = result.stderr if result.stderr else "<brak stderr>"

        output_message = f"--- WYNIK WYKONANIA ---\nExit Code: {result.returncode}\n\n--- STDOUT ---\n{stdout}\n\n--- STDERR ---\n{stderr}"

    except subprocess.TimeoutExpired:
        output_message = "BŁĄD: Polecenie przekroczyło limit czasu (300s)."
    except Exception as e:
        output_message = f"BŁĄD KRYTYCZNY: {str(e)}"

    # Dzielenie wiadomości, jeśli jest za długa dla Telegrama
    for i in range(0, len(output_message), 4096):
        context.bot.send_message(chat_id=update.effective_chat.id, text=output_message[i:i+4096])

# --- Główna Pętla Demona ---
def main():
    updater = Updater(token=config['telegram_bot_token'], use_context=True)
    dispatcher = updater.dispatcher

    dispatcher.add_handler(CommandHandler('start', start))
    dispatcher.add_handler(MessageHandler(Filters.text & (~Filters.command), execute_command))

    print("Agent Claw uruchomiony. Nasłuchuję na polecenia z Telegrama...")
    updater.start_polling()
    updater.idle()

if __name__ == '__main__':
    main()
