# Assignment 3 course audit

The four screenshots supply filenames. This audit maps their visible concepts to the existing application and targeted additions. File paths like `users/service.ts` are relative to `src/modules/`. **A1** is the API Vitest suite, **A2** is the Posts and Comments suite, **A3** is the Assignment 3 suite, **TS** is the TypeScript check, and **Newman** is the collection regression. The status column describes the project after Assignment 3. When the audit status is “Already implemented” and the baseline is “Missing,” the code was added in this assignment.

| Q | Screenshot filename | Baseline | Status | Location | Coverage and external dependencies | Verification |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `01_Intro_And_Session_Flow.mkv` | Already implemented | Already implemented | auth/routes.ts → auth/controller.ts → AuthService → User/Credential → send | Express parses JSON, Zod validates registration, the service hashes and persists, and the controller sends the shared envelope. | A1 + Newman |
| 2 | `02_DTO.mkv` | Already implemented | Already implemented | users/validation.ts profileInput; users/service.ts publicCard | Reuse the inferred input contract and explicit response fields. The example shows the same pattern for a nested DTO. | A1 + TS |
| 3 | `03_Validation.mkv` | Already implemented | Already implemented | auth/validation.ts; users/validation.ts; posts/routes.ts; comments/routes.ts | Reuse strict bodies and ID validation. | A1 + A2 |
| 4 | `04_Infere_Type.mkv` | Already implemented | Already implemented | users/validation.ts PartialProfileUpdate | Reuse Zod inference and demonstrate it in the course entry DTO. | TS |
| 5 | `05_DB_Connection_And_User_Model.mkv` | Already implemented | Already implemented | src/server.ts; src/config/index.ts; src/models/index.ts User | One configured connection with a five-second selection timeout, required email/username, and unique indexes. | Smoke + A1 |
| 6 | `06_User_Repository.mkv` | Partially implemented | Educational example | course-examples/mongoose.ts courseEntries; users/service.ts requireUser | Existing Mongoose model calls provide data access. Add narrow example helpers without a production repository framework. | A3 |
| 7 | `07_Solve_Input_Validation_Middleware.mkv` | Already implemented | Already implemented | auth/controller.ts; users/routes.ts; src/middleware/errors.ts errorHandler | Route-level parsing rejects invalid data; Express forwards thrown validation errors to the shared 400 handler. | A1 + A2 + A3 |
| 8 | `08_DB_Base_Create.mkv` | Partially implemented | Educational example | course-examples/mongoose.ts create | Typed reusable create helper complements direct Mongoose create calls. | A3 + TS |
| 9 | `09_CreateOne_And_FindOne.mkv` | Already implemented | Already implemented | AuthService.register; posts/service.ts requirePost | Reuse User.create and filtered Post.findOne with 404 handling. | A1 + A2 |
| 10 | `10_FindById_And_Find.mkv` | Already implemented | Already implemented | src/middleware/auth.ts authenticate; users/service.ts discover | Reuse findById and filtered find, with public projection for discovery. | A1 + A2 |
| 11 | `11_Update_And_Delete.mkv` | Already implemented | Already implemented | posts/service.ts updatePost/deletePost; comments/service.ts | Owner-aware writes, safe fields, and physical deletion after comment cleanup. | A2 + Newman |
| 12 | `12_Signup_Needs(Hash, encryption and nodemailer.mkv` | Already implemented | Already implemented | AuthService.register/login; src/utils/crypto.ts; src/utils/mailer.ts SmtpMailer | bcrypt hashes and compares passwords. Random credentials are digest-stored. SMTP uses configured Mailpit defaults. Live SMTP pending. | A1 + disposable inbox |
| 13 | `01_intro_And_Recape.mkv` | Already implemented | Already implemented | auth/routes.ts authRoutes; auth/controller.ts authController | Registration, session and account recovery are routed through AuthService. Google shares session creation. | A1 + Newman |
| 14 | `02_Signup.mkv` | Already implemented | Already implemented | AuthService.register; src/models/index.ts User | Reuse normalized inputs, uniqueness, bcrypt and verification. | A1 + Newman |
| 15 | `03_Login.mkv` | Already implemented | Already implemented | AuthService.login/createSession; auth/controller.ts | Reuse validation, password comparison and JWT/refresh session response. | A1 + Newman |
| 16 | `04_Cycle_Login.mkv` | Already implemented | Already implemented | AuthService.refresh/logout; authenticate | Reuse rotation, replay revocation, expiry and logout. | A1 + Newman |
| 17 | `05_Remain_Authentication(confirm - forget password).mkv` | Already implemented | Already implemented | AuthService.verifyEmail/forgotPassword/resetPassword | Reuse expiring credentials and reset-driven session invalidation. | A1 + Newman |
| 18 | `06_Cycle_Test_On_Auth.mkv` | Already implemented | Already implemented | tests/api.test.ts authentication suite | Run registration, verification, login, rotation and logout coverage. | A1 + Newman |
| 19 | `07_Social_Login.mkv` | External configuration required | External configuration required | auth/google.ts GoogleSignIn | Reuse PKCE, state, nonce, verified identity and subject lookup. Existing-email collisions are rejected. Live provider needs Google credentials. | A1 mock |
| 20 | `08_Test_Social_Login.mkv` | Already implemented | Already implemented | tests/api.test.ts Google callback tests | Mock token exchange and verification, with failure and replay coverage. | A1 mock |
| 21 | `09_Test_Part2.mkv` | Already implemented | Already implemented | tests/api.test.ts; tests/assignment2.test.ts | Existing negative cases cover malformed input, expiry, ownership and private access. | A1 + A2 |
| 22 | `10_User_service.mkv` | Already implemented | Already implemented | users/service.ts getProfile/updateProfile/setVisibility | Reuse service responsibilities and expose an optional authenticated picture URL. | A1 + A3 |
| 23 | `11_Authorization_Middleware.mkv` | Already implemented | Already implemented | users/service.ts canView; posts/service.ts; comments/service.ts; follows/service.ts decide | Authentication middleware precedes resource-specific authorization. Ownership comes from authenticated identity or stored relationships. | A1 + A2 + A3 |
| 24 | `12_Authentication_Middleware.mkv` | Already implemented | Already implemented | src/middleware/auth.ts authenticate | Verify Bearer JWT, session ownership, revocation, expiry and user auth version. | A1 |
| 25 | `13_Cycle_Test.mkv` | Already implemented | Already implemented | tests/api.test.ts; tests/assignment2.test.ts; postman/run-assignment3-regression.mjs | Run the existing end-to-end cycles using isolated data. | A1 + A2 + Newman |
| 26 | `01_Intro_And_Session_Flow.mkv` | Missing | Educational example | course-examples/mongoose.ts courseEntries; uploads/multipart.ts withUpload | Upload parsing and cleanup run on authenticated routes. Hooks execute according to the document, query or model API involved. | A3 |
| 27 | `02_What_Is_Hook.mkv` | Missing | Educational example | course-examples/mongoose.ts courseEntries | Document hooks run on document validation/save, query hooks run on query execution, and insertMany uses model middleware. | A3 |
| 28 | `03_Pre_Post_Save.mkv` | Missing | Educational example | course-examples/mongoose.ts pre/post save | Record hook order on an isolated model. | A3 |
| 29 | `04_Save_Middleware_Functions.mkv` | Missing | Educational example | course-examples/mongoose.ts async pre-save and synchronous post-save | Register hooks before model compilation. Throwing or rejecting a pre hook stops its operation. | A3 |
| 30 | `05_Is_Modified_And_Is_Direct_Modified.mkv` | Missing | Educational example | tests/assignment3.test.ts isolated hook test | Changing details.title marks details modified indirectly. | A3 |
| 31 | `06_IsSelect_Vs_IsDirectSelected.mkv` | Missing | Educational example | tests/assignment3.test.ts isolated hook test | Projecting details.title selects the ancestor path indirectly. | A3 |
| 32 | `07_IsNew.mkv` | Missing | Educational example | tests/assignment3.test.ts isolated hook test | Compare isNew before and after save and in save hooks. | A3 |
| 33 | `08_Validate_Pre_Post.mkv` | Missing | Educational example | course-examples/mongoose.ts pre/post validate | Document validation runs before custom pre-save and rejects invalid input. | A3 |
| 34 | `09_Naming_Conflict.mkv` | Missing | Educational example | course-examples/mongoose.ts Assignment3CourseEntry | Use a distinct model registry name and explicit collection name to avoid collisions. | A3 |
| 35 | `10_FindOne_Apply_Soft_Delete.mkv` | Partially implemented | Educational example | course-examples/mongoose.ts active query policy; posts/service.ts active | Hide soft-deleted example entries. Existing post deletion uses a temporary cleanup marker followed by physical removal. | A3 + A2 |
| 36 | `11_Find_And_CountDocuments.mkv` | Already implemented | Already implemented | users/service.ts discover; course-examples/mongoose.ts countDocuments hook | Reuse filtered discovery/counting and test matching active-record filters in the example. | A1 + A3 |
| 37 | `12_UpdateOne_apply_SoftDelete.mkv` | Partially implemented | Educational example | course-examples/mongoose.ts softDelete and updateOne filter | Soft-delete and block later updates in the isolated model. | A3 |
| 38 | `13_Delete_One.mkv` | Partially implemented | Educational example | course-examples/mongoose.ts deleteOne hook; posts/service.ts deletePost | Example verifies query middleware and physical removal, including removal of a previously hidden entry. | A3 + A2 |
| 39 | `14_InsertMany.mkv` | Missing | Educational example | course-examples/mongoose.ts insertMany hook | Validate bulk documents and show model middleware runs without per-document save hooks. | A3 |
| 40 | `15_What_Is_S3.mkv` | Missing | Educational example | docs/ASSIGNMENT3_SETUP_AND_TESTING.md optional AWS section | Use a private object store for bytes. MongoDB holds the profile object's key. | Docs |
| 41 | `16_Setup_Multer.mkv` | Missing | Already implemented | uploads/multipart.ts withUpload | Route-local Multer with one file, zero fields and bounded disk storage. | A3 |
| 42 | `17_Multer_Service_And_Session_Summary.mkv` | Missing | Already implemented | uploads/multipart.ts withUpload; uploads/routes.ts | Shared upload handling validates files, translates errors and removes temporary data. | A3 |
| 43 | `01_Recap.mkv` | Missing | Already implemented | src/app.ts createApp; uploads/storage.ts createStorage | Boot with storage disabled. Inject a storage implementation in tests. | Smoke + A3 |
| 44 | `02_Handle_Multer.mkv` | Missing | Already implemented | uploads/multipart.ts withUpload/imageType | Validate multipart input, presence, limits and image signatures. | A3 |
| 45 | `03_S3_Confige.mkv` | Missing | External configuration required | src/config/index.ts; uploads/storage.ts createStorage | Region and bucket are optional. SDK uses its credential chain. Live AWS requires configuration. | Smoke + A3 mock |
| 46 | `04_S3_Tools.mkv` | Missing | External configuration required | uploads/storage.ts s3Storage | Use SDK v3 for upload, read, delete and list. Live AWS requires configuration. | A3 mock |
| 47 | `05_Implement_Upload.mkv` | Missing | External configuration required | uploads/routes.ts assetRoutes; withUpload | Authenticate, generate a private owner-scoped key and enforce upload limits. | A3 mock |
| 48 | `06_Implement_Profile_Picture.mkv` | Missing | External configuration required | uploads/routes.ts profilePictureRoutes; User.avatarKey | Owner-only replacement and privacy-aware delivery. Keep legacy avatarUrl and expose a separate profilePictureUrl. | A3 mock |
| 49 | `07_Test.mkv` | Missing | Already implemented | tests/assignment3.test.ts upload cases | Run HTTP tests with fake storage and managed multipart with a mocked SDK client. | A3 |
| 50 | `08_Modify_Multer.mkv` | Missing | Already implemented | uploads/multipart.ts withUpload | One parser setup with different size and image constraints for the two use cases. | A3 |
| 51 | `09_Upload_Assets.mkv` | Missing | External configuration required | uploads/routes.ts assetRoutes | Use the authenticated user's ObjectId in the key prefix as ownership metadata. | A3 mock |
| 52 | `10_What_Is_lib_storage.mkv` | Missing | External configuration required | uploads/storage.ts Upload | Use managed multipart upload with bounded part size and concurrency. | A3 SDK mock |
| 53 | `11_Implement_Upload_Large_Assets.mkv` | Missing | External configuration required | uploads/storage.ts upload; uploads/multipart.ts withUpload | Disk spool, streaming multipart parts and abort cleanup. Live bucket configuration pending. | A3 SDK mock |
| 54 | `12_Get_file.mkv` | Missing | External configuration required | uploads/routes.ts deliver; uploads/storage.ts get | Authorize before streaming the object. | A3 mock |
| 55 | `13_Download_File_And_Change_File_name.mkv` | Missing | External configuration required | uploads/routes.ts GET asset with filename | Set a validated attachment filename while preserving the S3 object key. | A3 mock |
| 56 | `14_Delete_Assets.mkv` | Missing | External configuration required | uploads/storage.ts remove; uploads/routes.ts DELETE asset | Check existence and scope deletion to the owner namespace. | A3 mock |
| 57 | `15_List_Keys.mkv` | Missing | External configuration required | uploads/storage.ts list; uploads/routes.ts GET assets | List up to 50 keys per page with an owner prefix. | A3 mock |
| 58 | `16_PerPend_Concept.mkv` | Missing | Missing | Existing course examples and notes reviewed | Lesson meaning cannot be established from this title. Lesson content is needed. | Pending |
| 59 | `17_Summary.mkv` | Missing | Already implemented | This question map and setup guide | Record reused application behavior, isolated examples and externally configured flows. | Docs + TS |

## Assignment requirements

1. **Feed integration.** `GET /api/feed` uses the existing Post, User and Follow models and session authentication. It filters out posts undergoing deletion and authors without verified profiles. The result includes own posts, public posts, and private posts from accepted follows. Pagination sorts by descending creation date and then descending ObjectId, with `page` from 1–1000 and `limit` from 1–50. The existing `GET /api/posts` still lists the authenticated author's posts.
2. **Notification collection.** `src/models/notification.ts` defines `notifications`. Startup initializes it on the existing connection with an empty collection when absent. The target is a Comment ObjectId for `new_comment` and a Follow ObjectId for `follow_request` or `follow_accepted`. Schema validation checks type and ObjectId format. MongoDB references identify the related model and do not enforce referential integrity.

| Field | Type and default |
| --- | --- |
| `notification_id` | String, generated UUID v4, unique |
| `recipient_id` | ObjectId, User reference |
| `sender_id` | ObjectId, User reference |
| `type` | String enum, `new_comment`, `follow_request`, `follow_accepted` |
| `target_id` | ObjectId, meaning determined by type |
| `is_read` | Boolean, defaults to `false` |
| `created_at` | Date, defaults to current time |

All seven fields are required after defaults apply. Indexes are `_id_`, unique `notification_id_1`, and `recipient_id_1_created_at_-1`. The tests cover creation, defaults, invalid values, duplicate rejection, and preservation of User/Post/Comment fixtures.
