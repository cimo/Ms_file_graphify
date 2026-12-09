# Ms_file_graphify
Microservice file graphify.

Depend on "Ms_cronjob" (use "ms_cronjob-volume" to share the certificate).

It's possible to use a custom certificate instead of self‑signed.
Just add it to the "/certificate/custom/" folder and change the env variable before build the container.

## Info:
- Cross platform (Windows, Linux)
- WSLg for WSL2 (Run linux GUI app directly in windows) with full nvidia GPU host support.

## Trust proxy
For forward the ip of the user, when this microservice is called from a proxy or from another service, add the ip of the machine that connects directly to the microservice to "MS_FG_TRUST_PROXY" in "env/local.env":
```
MS_FG_TRUST_PROXY='loopback,x.x.x.x'
```

## Installation
1. For build and up with GPU write on host terminal:
```
bash docker/container_execute.sh "local" "build-up" "gpu"
```

2. For build and up with CPU write on host terminal:
```
bash docker/container_execute.sh "local" "build-up" "cpu"
```

3. Just for up with GPU write on host terminal:
```
bash docker/container_execute.sh "local" "up" "gpu"
```

4. Just for up with CPU write on host terminal:
```
bash docker/container_execute.sh "local" "up" "cpu"
```

## Reset
1. Delete this from the root:
    - .cache
    - .cuda
    - .local
    - .npm
    - .nv
    - .pki
    - .venv
    - dist
    - node_modules
    - package-lock.json

2. Follow the "Installation" instructions.

## Api
1. Info
```
url = https://localhost:1049/info
method = GET
```

2. Login
```
url = https://localhost:1049/login
method = GET
```

3. Store
```
url = https://localhost:1049/api/store
method = POST

form-data

key             value
---             ---
file            result.md
owner           "xxx"
fileName        "Document.pdf"
```

4. Store check
```
url = https://localhost:1049/api/store-check
method = POST

json

{
    "uniqueId": "xxx"
}
```

5. Search
```
url = https://localhost:1049/api/search
method = POST

json

{
    "owner": "xxx",
    "prompt": "xxx",
    "entityList": [],
    "rowList": []
}
```

6. Delete
```
url = https://localhost:1049/api/delete
method = POST

json

{
    "owner": "xxx",
    "fileName": "Document.pdf"
}
```

7. Rename
```
url = https://localhost:1049/api/rename
method = POST

json

{
    "owner": "xxx",
    "fileNameNew": "Document_new.pdf",
    "fileName": "Document.pdf"
}
```

8. Html generate
```
url = https://localhost:1049/api/html-generate
method = POST

json

{
    "owner": "xxx"
}
```

9. Logout
```
url = https://localhost:1049/logout
method = GET
```
