# ===============================
# RFID Top-Up Edge Controller
# ===============================

import network
import time
import json
from umqtt.simple import MQTTClient
from mfrc522 import MFRC522

import utils.transport
import utils.session
TEAM_ID = "batidao"
WIFI_SSID = "EdNet"
WIFI_PASSWORD = "Huawei@123"

MQTT_BROKER = "157.173.101.159"
MQTT_PORT = 1883
MQTT_CLIENT_ID = "esp8266_" + TEAM_ID

BASE_TOPIC = f"rfid/{TEAM_ID}/"
STATUS_TOPIC = BASE_TOPIC + "card/status"
TOPUP_TOPIC = BASE_TOPIC + "card/topup"
BALANCE_TOPIC = BASE_TOPIC + "card/balance"

SCK_PIN = 14
MOSI_PIN = 13
MISO_PIN = 12
RST_PIN = 0
CS_PIN = 2

BLOCK_NUMBER = 8
DEFAULT_KEY = [0xFF] * 6

reader = MFRC522(SCK_PIN, MOSI_PIN, MISO_PIN, RST_PIN, CS_PIN)

client = None  # global client reference


# ================= WIFI =================
def connect_wifi():
    wlan = network.WLAN(network.STA_IF)
    wlan.active(True)

    if not wlan.isconnected():
        print("Connecting WiFi...")
        wlan.connect(WIFI_SSID, WIFI_PASSWORD)

        timeout = 20
        while not wlan.isconnected() and timeout > 0:
            time.sleep(1)
            timeout -= 1

    if wlan.isconnected():
        print("WiFi connected:", wlan.ifconfig())
    else:
        print("WiFi FAILED")


# ================= MQTT =================
def mqtt_connect():
    global client
    while True:
        try:
            print("Connecting MQTT...")
            client.connect()
            client.subscribe(TOPUP_TOPIC)
            print("MQTT connected & subscribed")
            break
        except:
            print("MQTT retrying...")
            time.sleep(5)


# ================= SAFE BALANCE READ =================
def read_balance(uid):
    reader.select_tag(uid)

    if reader.auth(reader.AUTHENT1A, BLOCK_NUMBER, DEFAULT_KEY, uid) != reader.OK:
        reader.stop_crypto1()
        return 0

    block = reader.read(BLOCK_NUMBER)
    reader.stop_crypto1()

    if block:
        try:
            return int.from_bytes(bytes(block[:4]), 'big')
        except:
            return 0
    return 0


# ================= SAFE BALANCE WRITE =================
def write_balance(uid, new_balance):
    reader.select_tag(uid)

    if reader.auth(reader.AUTHENT1A, BLOCK_NUMBER, DEFAULT_KEY, uid) != reader.OK:
        reader.stop_crypto1()
        return False

    data = new_balance.to_bytes(4, 'big') + bytes([0]*12)
    status = reader.write(BLOCK_NUMBER, data)

    reader.stop_crypto1()
    return status == reader.OK


# ================= MQTT CALLBACK =================
def on_mqtt_message(topic, msg):
    global client

    try:
        data = json.loads(msg)
        target_uid = data.get("uid")
        amount = data.get("amount", 0)

        if amount <= 0:
            return

        print("Top-up command:", target_uid, amount)

        (status, uid) = reader.anticoll()
        if status != reader.OK:
            print("No card present")
            return

        current_uid = ''.join('{:02X}'.format(x) for x in uid)

        if current_uid != target_uid:
            print("UID mismatch")
            return

        current_balance = read_balance(uid)
        new_balance = current_balance + amount

        if write_balance(uid, new_balance):
            print("Balance updated:", new_balance)

            client.publish(BALANCE_TOPIC, json.dumps({
                "uid": current_uid,
                "balance": new_balance
            }))
        else:
            print("Write failed")

    except Exception as e:
        print("MQTT error:", e)


# ================= MAIN =================
connect_wifi()

client = MQTTClient(MQTT_CLIENT_ID, MQTT_BROKER, MQTT_PORT)
client.set_callback(on_mqtt_message)

mqtt_connect()

print("System Ready...")

while True:
    try:
        client.check_msg()

        (status, _) = reader.request(reader.REQIDL)
        if status == reader.OK:
            (status, uid) = reader.anticoll()
            if status == reader.OK:

                uid_str = ''.join('{:02X}'.format(x) for x in uid)
                balance = read_balance(uid)

                print("Card:", uid_str, "Balance:", balance)

                client.publish(STATUS_TOPIC, json.dumps({
                    "uid": uid_str,
                    "balance": balance
                }))

        time.sleep(0.4)

    except Exception as e:
        print("Main loop error:", e)
        mqtt_connect()
        time.sleep(2)