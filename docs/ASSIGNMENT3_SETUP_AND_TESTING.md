# Assignment 3 setup and testing

## Start the backend

1. On Windows, open **Services** and start **MongoDB Server (MongoDB)** if it is stopped. Keep `MONGODB_URI=mongodb://127.0.0.1:27017/social_app_course` in your local `.env` unless your existing connection uses a different host. Copy `.env.example` only if you need a local configuration. Set your own JWT secret.
2. Run `npm.cmd ci` when dependencies need installation. Run `npm.cmd run dev`, then visit `http://localhost:3000/api/health`. Expect HTTP 200 with `{"success":true,"data":{"status":"ok"}}`.
3. For registration or password resets through Postman, start the existing Mailpit installation with SMTP on `127.0.0.1:1025` and open `http://localhost:8025` for the credential. See the [existing Mailpit instructions](../README.md). The Postman regression runner uses a disposable test inbox.

## Verify with MongoDB Compass

1. Open **Add New Connection** and connect with `mongodb://127.0.0.1:27017/social_app_course`. Select **social_app_course**, refresh it after the backend starts, and open **notifications → Documents**. An empty result is expected before any notification is inserted.
2. Open **notifications → Indexes**. Expect `_id_`, unique `notification_id_1`, and `recipient_id_1_created_at_-1` with recipient ascending and date descending.
3. For manual field inspection, run the following **from the repository** after a build. It inserts one generated fixture in the dedicated local namespace `social_app_course_test_compass`. Switch Compass to that namespace, refresh, and locate the displayed UUID under **notifications → Documents**. The fixture uses synthetic IDs because the schema checks their format. Remove that fixture by its UUID in Compass when finished.

   ```powershell
   node --input-type=module -e "import mongoose from 'mongoose'; import { Notification } from './dist/models/notification.js'; await mongoose.connect('mongodb://127.0.0.1:27017/social_app_course_test_compass'); try { await Notification.init(); const oid = () => new mongoose.Types.ObjectId(); const fixture = await Notification.create({recipient_id:oid(),sender_id:oid(),target_id:oid(),type:'new_comment'}); console.log(fixture.notification_id); } finally { await mongoose.disconnect(); }"
   ```

4. In **social_app_course**, open the existing **users**, **posts**, and **comments** collections. Check known IDs with `{ _id: ObjectId("<known ID>") }` and compare familiar records to a previously recorded sample if you have one.
5. If you see a connection refusal, check Windows Services and run `Test-NetConnection 127.0.0.1 -Port 27017`. Check that the app and Compass use the same host and port. If the collection is absent, inspect the backend startup output and refresh Compass. Creating a collection and its indexes requires suitable MongoDB permissions.

## Postman

Import [the Assignment 3 collection](../postman/Assignment3_SocialApp.postman_collection.json) and [its example environment](../postman/Assignment3_Local.postman_environment.json). You can also use the Assignment 3 folder in the combined collection. Select **Assignment 3 Local (example)** and fill `emailA`–`emailC` and `passwordA`–`passwordC` locally with three verified, disposable accounts. Start with A having no relationship with C. B is set public and C is set private by the smoke requests. Keep the populated environment and any exported run results private.

| Order | Folder | Requests | Expected results |
| --- | --- | ---: | --- |
| 1 | 01 - Existing Functionality Check | 13 | Login, profiles, post and comment fixtures succeed. A cannot read C's private profile. |
| 2 | 02 - Feed Integration | 13 | Own/public posts visible, C hidden before follow acceptance, paging changes results, and anonymous/invalid requests return 401/400. The final requests remove fixtures and A's follow. |
| 3 | 05 - Validation and Error Handling | 7 | Assert 400, 401, 403, 404 and 503 with S3 disabled. |
| Optional 4 | 03 - Multer and Profile Picture | 7 | Enable test S3, then manually choose each file. Expect successful upload, 400 missing file, 401 anonymous, 415 unsupported, 413 oversized and 404 for the unsupported other-user write path. |
| Optional 5 | 04 - S3 Assets | 11 | Enable test S3 and manually choose a small file and a multipart file. Verify download headers, owner-only access/list/delete and 400 for an invalid ID. |

If an automatic run stops in folder 02, use its final cleanup requests for any fixtures created. If tokens expire before the manual folders, resend the three login requests in folder 01. Notifications are verified with model tests and Compass.

## Optional private AWS setup

S3 stores uploaded bytes as objects addressed by keys. Profile metadata stays in MongoDB. Uploaded files go to a private, dedicated bucket, using the `assignment3/<user ID>/assets/` and `assignment3/<user ID>/profile/` prefixes.

1. Create a test bucket in your chosen AWS Region with **Block Public Access** enabled. Keep the bucket private. Allow the app role `s3:GetObject`, `s3:PutObject`, `s3:DeleteObject`, and `s3:AbortMultipartUpload` on `arn:aws:s3:::<bucket>/assignment3/*`. Scope `s3:ListBucket` on the bucket ARN to requests with the relevant `assignment3/*` prefixes. `GetObject` also authorizes the HEAD check. For manual multipart inspection, use a separate operator identity with `s3:ListBucketMultipartUploads` and, if necessary, `s3:ListMultipartUploadParts`.
2. Use your existing AWS CLI/SSO profile and the SDK credential chain. For SSO, run `aws sso login --profile <test-profile>` and set `$env:AWS_PROFILE = '<test-profile>'` in the PowerShell session that starts the app. In `.env`, set `AWS_REGION`, `AWS_S3_BUCKET`, and `S3_UPLOADS_ENABLED=true`, then restart. With storage disabled or missing its bucket/region, authenticated upload requests return 503.
3. Run the two manual folders. A profile picture accepts PNG, JPEG, or WebP with matching signatures, up to 2 MiB. Generic assets accept one nonempty file up to 25 MiB as opaque binary. Choose a generic file over 5 MiB and under 25 MiB to exercise managed multipart. Multer writes to temporary disk. The SDK streams through up to two queued 5 MiB parts. Downloads choose a safe attachment name using `?filename=course.bin`.
4. Use the folder's delete requests to remove the test assets. To remove the remaining disposable profile picture, use the bucket console to delete its exact key under the test user's profile prefix. For abandoned multipart parts, inspect active uploads under `assignment3/` with the authorized operator or use the bucket's incomplete multipart upload lifecycle rule as a cleanup backstop. Check the prefix for leftover keys, and check object versions if versioning is enabled. Set `S3_UPLOADS_ENABLED=false` and restart when done.

The SDK's multipart success and failure/abort path ran with mocked S3 calls. Live AWS and Google OAuth require user configuration. Live SMTP through Mailpit was outside the automated test run.

## Verification commands

```powershell
npm.cmd run typecheck
npm.cmd run check:examples
npm.cmd run build
$env:TEST_MONGODB_URI = 'mongodb://127.0.0.1:27017/social_app_course_test'
npm.cmd test
npm.cmd run validate:artifacts
$env:S3_UPLOADS_ENABLED = 'false'
npm.cmd run smoke
$env:MONGOMS_SYSTEM_BINARY = 'C:/Program Files/MongoDB/Server/9.0/bin/mongod.exe'
node postman/run-assignment3-regression.mjs
```

Use `TEST_MONGODB_URI` only with a disposable test database. The older API suite clears its test collections. The Assignment 2 and 3 suites using this override each get a fresh namespace. With this override unset, the Vitest suites use MongoDB Memory Server. The Newman runner always starts its own MongoDB instance and never uses the development database. Adjust `MONGOMS_SYSTEM_BINARY` for your installation or let MongoDB Memory Server fetch its binary.
