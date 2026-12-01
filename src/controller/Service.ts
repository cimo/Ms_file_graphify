import Fs from /* webpackIgnore: true */ "fs";
import Readline from /* webpackIgnore: true */ "readline";
import { spawn, ChildProcessWithoutNullStreams } from /* webpackIgnore: true */ "child_process";
import Express, { Request, Response } from "express";
import { RateLimitRequestHandler } from "express-rate-limit";
import { Ca } from "@cimo/authentication/dist/src/Main.js";
import { Cq } from "@cimo/queue/dist/src/Main.js";

// Source
import * as helperSrc from "../HelperSrc.js";
import * as modelService from "../model/Service.js";
import ControllerUpload from "./Upload.js";

export default class Service {
    // Variable
    private app: Express.Express;
    private limiter: RateLimitRequestHandler;
    private controllerUpload: ControllerUpload;
    private jobObject: Record<string, modelService.Ijob>;
    private cq: Cq;
    private engineProcess: ChildProcessWithoutNullStreams;
    private engineResolveObject: Record<string, (engineLine: modelService.IengineLine) => void>;

    // Method
    private jobExpire = (uniqueId: string): void => {
        setTimeout(() => {
            delete this.jobObject[uniqueId];
        }, helperSrc.PERSISTENCE_SECOND * 1000);
    };

    private engineLine = (line: string): void => {
        const lineObject = JSON.parse(line) as modelService.IengineLine;

        this.engineResolveObject[lineObject.uniqueId](lineObject);

        delete this.engineResolveObject[lineObject.uniqueId];
    };

    private engine = (uniqueId: string, action: string, argumentObject: Record<string, unknown>): Promise<modelService.IengineLine> => {
        return new Promise((resolve) => {
            this.engineResolveObject[uniqueId] = resolve;

            this.engineProcess.stdin.write(`${JSON.stringify({ action, uniqueId, ...argumentObject })}\n`);
        });
    };

    private engineResponse = async (action: string, argumentObject: Record<string, unknown>, response: Response): Promise<void> => {
        const engineLine = await this.engine(helperSrc.generateUniqueId(), action, argumentObject);

        if (engineLine.error !== undefined) {
            helperSrc.writeLog(`Service.ts - engineResponse() - engine() - ${action}`, engineLine.error);

            helperSrc.responseBody({ state: "ko", message: engineLine.error }, response, 500);
        } else {
            helperSrc.responseBody({ state: "ok", message: "", data: engineLine.data }, response, 200);
        }
    };

    constructor(app: Express.Express, limiter: RateLimitRequestHandler) {
        this.app = app;
        this.limiter = limiter;
        this.controllerUpload = new ControllerUpload();
        this.jobObject = {};
        this.cq = new Cq(helperSrc.QUEUE);
        this.engineProcess = spawn(`${helperSrc.PATH_ROOT}.venv/bin/python3`, [`${helperSrc.PATH_ROOT}onnx/worker.py`]);
        this.engineResolveObject = {};

        this.engineProcess.stderr.pipe(Fs.createWriteStream(`${helperSrc.PATH_ROOT}${helperSrc.PATH_LOG}onnx.log`, { flags: "a" }));

        Readline.createInterface({ input: this.engineProcess.stdout }).on("line", this.engineLine);
    }

    api = (): void => {
        this.app.post("/api/store", this.limiter, Ca.authenticationMiddleware, (request: Request, response: Response) => {
            const uniqueId = helperSrc.generateUniqueId();

            this.controllerUpload
                .execute(request, true, false, `${helperSrc.PATH_ROOT}${helperSrc.PATH_FILE}input/${uniqueId}/`)
                .then(async (resultControllerUpload) => {
                    if (resultControllerUpload.message !== "") {
                        helperSrc.responseBody({ state: "ko", message: resultControllerUpload.message }, response, 200);

                        return;
                    }

                    let fileNameMarkdown = "";
                    let owner = "";
                    let fileName = "";

                    for (let a = 0; a < resultControllerUpload.formDataList.length; a++) {
                        const formData = resultControllerUpload.formDataList[a];

                        if (formData.name === "file" && formData.fileName) {
                            fileNameMarkdown = formData.fileName;
                        } else if (formData.name === "owner" && formData.buffer) {
                            owner = formData.buffer.toString();
                        } else if (formData.name === "fileName" && formData.buffer) {
                            fileName = formData.buffer.toString();
                        }
                    }

                    const fileDetail = await helperSrc.fileDetail(fileNameMarkdown);

                    const pathInput = `${helperSrc.PATH_ROOT}${helperSrc.PATH_FILE}input/${uniqueId}/${fileDetail.baseName}/${fileDetail.name}`;
                    const pathInputBasename = `${helperSrc.PATH_ROOT}${helperSrc.PATH_FILE}input/${uniqueId}/`;

                    let messageParameter = "";

                    if (owner === "") {
                        messageParameter = "Parameter 'owner' is missing.";
                    } else if (fileName === "") {
                        messageParameter = "Parameter 'fileName' is missing.";
                    }

                    if (messageParameter !== "") {
                        helperSrc.responseBody({ state: "ko", message: messageParameter }, response, 200);

                        const fileOrFolderDeleteInput = await helperSrc.fileOrFolderDelete(pathInputBasename);

                        if (typeof fileOrFolderDeleteInput !== "boolean") {
                            helperSrc.writeLog(
                                "Service.ts - api() - post(/api/store) - messageParameter - fileOrFolderDelete()",
                                fileOrFolderDeleteInput.toString()
                            );
                        }

                        return;
                    }

                    this.jobObject[uniqueId] = {
                        state: "",
                        message: "",
                        isError: false
                    };

                    this.cq.jobList.push({
                        id: uniqueId,
                        owner,
                        callback: async () => {
                            const engineLine = await this.engine(uniqueId, "store", { owner, fileName, pathInput });

                            if (engineLine.error !== undefined) {
                                this.jobObject[uniqueId].state = "ko";
                                this.jobObject[uniqueId].message = engineLine.error;
                                this.jobObject[uniqueId].isError = true;
                            } else {
                                this.jobObject[uniqueId].state = engineLine.data as string;
                            }

                            this.jobExpire(uniqueId);

                            const fileOrFolderDeleteInput = await helperSrc.fileOrFolderDelete(pathInputBasename);

                            if (typeof fileOrFolderDeleteInput !== "boolean") {
                                helperSrc.writeLog(
                                    "Service.ts - api() - post(/api/store) - engine() - fileOrFolderDelete()",
                                    fileOrFolderDeleteInput.toString()
                                );
                            }
                        }
                    });

                    this.cq.process();

                    helperSrc.responseBody({ state: "ok", message: "", data: uniqueId }, response, 200);
                })
                .catch((error: Error) => {
                    helperSrc.writeLog("Service.ts - api() - post(/api/store) - execute() - catch()", error.message);

                    helperSrc.responseBody({ state: "ko", message: error.message }, response, 500);
                });
        });

        this.app.post("/api/store-check", Ca.authenticationMiddleware, (request: Request, response: Response) => {
            const body = request.body as modelService.IapiCheckBody;

            const uniqueId = body.uniqueId;

            const isJobExists = typeof uniqueId === "string" && Object.hasOwn(this.jobObject, uniqueId);
            const job = isJobExists ? this.jobObject[uniqueId] : undefined;

            if (!job) {
                helperSrc.responseBody({ state: "ko", message: "Job not found." }, response, 200);
            } else if (job.state === "") {
                const stateQueue = this.cq.state(uniqueId);

                helperSrc.responseBody({ state: stateQueue.name, message: "", data: stateQueue.position }, response, 200);
            } else {
                helperSrc.responseBody({ state: job.state, message: job.message }, response, job.isError ? 500 : 200);

                delete this.jobObject[uniqueId];
            }
        });

        this.app.post("/api/search", this.limiter, Ca.authenticationMiddleware, async (request: Request, response: Response) => {
            const body = request.body as modelService.IapiSearchBody;

            const owner = body.owner;
            const prompt = body.prompt;
            const entityList = body.entityList;
            const rowList = body.rowList;

            if (typeof owner !== "string" || owner === "") {
                helperSrc.responseBody({ state: "ko", message: "Parameter 'owner' is missing." }, response, 200);
            } else {
                await this.engineResponse("search", { owner, prompt, entityList, rowList }, response);
            }
        });

        this.app.post("/api/delete", this.limiter, Ca.authenticationMiddleware, async (request: Request, response: Response) => {
            const body = request.body as modelService.IapiDeleteBody;

            const owner = body.owner;
            const fileName = body.fileName;

            if (typeof owner !== "string" || owner === "") {
                helperSrc.responseBody({ state: "ko", message: "Parameter 'owner' is missing." }, response, 200);
            } else {
                await this.engineResponse("delete", { owner, fileName }, response);
            }
        });

        this.app.post("/api/rename", this.limiter, Ca.authenticationMiddleware, async (request: Request, response: Response) => {
            const body = request.body as modelService.IapiRenameBody;

            const owner = body.owner;
            const fileNameNew = body.fileNameNew;
            const fileName = body.fileName;

            if (typeof owner !== "string" || owner === "") {
                helperSrc.responseBody({ state: "ko", message: "Parameter 'owner' is missing." }, response, 200);
            } else {
                await this.engineResponse("rename", { owner, fileNameNew, fileName }, response);
            }
        });

        this.app.post("/api/html-generate", Ca.authenticationMiddleware, async (request: Request, response: Response) => {
            const body = request.body as modelService.IapiHtmlGenerateBody;

            const owner = body.owner;

            if (typeof owner !== "string" || owner === "") {
                helperSrc.responseBody({ state: "ko", message: "Parameter 'owner' is missing." }, response, 200);
            } else {
                await this.engineResponse("htmlGenerate", { owner }, response);
            }
        });
    };
}
