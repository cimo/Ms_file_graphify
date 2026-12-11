import os

os.sched_setaffinity(0, range(max(1, os.cpu_count() // 2)))

import sys
import json
import concurrent.futures
import functools

sys.dont_write_bytecode = True

# Source
import engine

fileOutput = os.fdopen(os.dup(1), "w", encoding="utf-8")

os.dup2(2, 1)
sys.stdout = sys.stderr

def lineWrite(dataObject):
    fileOutput.write(f"{json.dumps(dataObject, ensure_ascii=False)}\n")
    fileOutput.flush()

engineObject = engine.Engine()
engineObject.load()

executorThread = concurrent.futures.ThreadPoolExecutor()

def jobExecute(payload):
    if payload["action"] == "store":
        return engineObject.store(payload["owner"], payload["fileName"], payload["pathInput"])

    if payload["action"] == "search":
        return engineObject.search(payload["owner"], payload["prompt"], payload["entityList"], payload["rowList"])

    if payload["action"] == "delete":
        return engineObject.delete(payload["owner"], payload["fileName"])

    if payload["action"] == "rename":
        return engineObject.rename(payload["owner"], payload["fileNameNew"], payload["fileName"])

    if payload["action"] == "htmlGenerate":
        return engineObject.htmlGenerate(payload["owner"])

def jobDone(uniqueId, future):
    if future.exception() is not None:
        print(f"Error: {future.exception()}")

        lineWrite({"uniqueId": uniqueId, "error": str(future.exception())})

        return

    lineWrite({"uniqueId": uniqueId, "data": future.result()})

print("Onnx - Ready")

for line in sys.stdin:
    payload = json.loads(line)

    future = executorThread.submit(jobExecute, payload)
    future.add_done_callback(functools.partial(jobDone, payload["uniqueId"]))
