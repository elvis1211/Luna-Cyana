

**Project Nexus** 

**Software Requirement Specification**

Version: 1.0

**HCM, Apr 2026**

**Approval Page**

| Prepared by:  |   Business Analyst | Signature: |  \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |
| :---- | :---- | :---- | :---- |
|  |  | Date: |  \_\_\_\_ /\_\_\_\_  / \_\_\_\_ |
|  |  |  |  |
|  |  |  |  |
| **Reviewed by:**  |  Business Analyst | Signature: |  \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |
|  |  | Date: |  \_\_\_\_ /\_\_\_\_  / \_\_\_\_ |
|  |  |  |  |
| **Supported by:** |    | Signature: |  \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |
|  |  | Date: |  \_\_\_\_ /\_\_\_\_  / \_\_\_\_ |
|  |  |  |  |
|  |  |  |  |
| **Approved by:**  |    | Signature: |  \_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_\_ |
|  |  | Date: |  \_\_\_\_ /\_\_\_\_  / \_\_\_\_ |

**Revision History**

| Date | Version | Author | Change Description |
| :---- | :---- | :---- | :---- |
| 04/06/2026 | 1.0 | HauNK | Create new |
|  |  |  |  |
|  |  |  |  |

**Table of Contents**

[1\.	Introduction	5](#introduction)

[1.1	Purpose	5](#purpose)

[1.2	Scope of Project	5](#scope-of-project)

[2\.	Overall Description	5](#overall-description)

[2.1	Business Context	5](#business-context)

[2.2	System Context Diagram	6](#system-context-diagram)

[2.3	System Actors	6](#system-actors)

[2.4	High-Level Logical Architecture	7](#high-level-logical-architecture)

[2.5	Component Diagram	7](#component-diagram)

[2.6	Configurations List	7](#configurations-list)

[2.7	Privileges List	10](#privileges-list)

[2.8	Event Message Table	12](#event-message-table)

[3\.	Software Requirements Specification	14](#software-requirements-specification)

[3.1	User Service	14](#user-service)

[3.1.1	Identity and Access Management	14](#identity-and-access-management)

[3.1.2	Reputation	17](#reputation)

[3.2	Notification Service	18](#notification-service)

[3.2.1	Event Logs Management	18](#event-logs-management)

[3.2.2	Health Check	19](#health-check)

[3.2.3	Notification	19](#notification)

[3.3	Catalog Service	20](#catalog-service)

[3.3.1	Product Management	20](#product-management)

[3.3.2	Category Management	20](#category-management)

[3.3.3	Search & Discovery	21](#search-&-discovery)

[3.4	Commerce Services	21](#commerce-services)

[3.4.1	Shopping Cart	21](#shopping-cart)

[3.4.2	Checkout & Payment	22](#checkout-&-payment)

[3.4.3	Order Management	23](#order-management)

[3.5	Auction Services	24](#auction-services)

[3.5.1	Auction Management	24](#auction-management)

[3.5.2	Bidding	25](#bidding)

[3.5.3	Auction Settlement	26](#auction-settlement)

[3.6	Fulfillment Service	27](#fulfillment-service)

[3.6.1	Inventory/Warehouse	27](#inventory/warehouse)

[3.6.2	Shipping & Logistics	29](#shipping-&-logistics)

[4\.	Other Requirements	31](#other-requirements)

[4.1	General implementation principles	31](#general-implementation-principles)

[4.2	API & Contract Management	31](#api-&-contract-management)

[4.3	Configuration & Secrects Management	31](#configuration-&-secrets-management)

[5\.	Non-functional Requirements	32](#non-functional-requirements)

[5.1	Performance & Scalability	32](#performance-&-scalability)

[5.2	Availability & Reliability	32](#availability-&-reliability)

[5.3	Data Consistency & Integrity	33](#data-consistency-&-integrity)

[5.4	Security & Compliance	33](#security-&-compliance)

[5.5	Observability & Monitoring	33](#observability-&-monitoring)

[5.6	Maintainability & Extensibility	33](#maintainability-&-extensibility)

[5.7	Deployment & Operations	34](#deployment-&-operations)

[5.8	Data Retention & Auditing	34](#data-retention-&-auditing)

1. # **Introduction** {#introduction}

   1. ## **Purpose** {#purpose}

This document defines the functional and non-functional requirements for the "Project Nexus" e-commerce marketplace platform. It serves as the primary source of truth for the development, quality assurance, and stakeholder teams to ensure the final product aligns with the business vision and strategic objectives.

2. ## **Scope of Project** {#scope-of-project}

The "Project Nexus" system is an online platform designed to connect Sellers with Buyers, facilitating the transaction of a diverse range of goods.

**In-Scope Features:**

* Account management for Buyers, Sellers, and Administrators.

* Comprehensive product, category, and inventory management.

* End-to-end shopping workflow: product search, shopping cart, checkout, and payment processing.

* Order management and fulfillment tracking.

* Rating and review systems for products and sellers.

* Management of promotional campaigns and discount codes.

**Out-of-Scope Features for Version 1.0:**

* In-house logistics and supply chain management system (the platform will integrate with third-party logistics providers).

* Internal corporate systems (e.g., Human Resources, Accounting).

* A dedicated mobile application for Sellers (Phase 1 will focus on a web-based portal).

2. # **Overall Description** {#overall-description}

   1. ## **Business Context** {#business-context}

While the e-commerce market is experiencing robust growth, users still face challenges in finding high-quality products at competitive prices within a seamless shopping experience. "Project Nexus" is conceived to address this gap by providing a reliable, user-friendly platform that integrates multiple value-added services for both buyers and sellers 

2. ## **System Context Diagram** {#system-context-diagram}

![][image1]

3. ## **System Actors** {#system-actors}

| Actor | Description |
| ----- | ----- |
| **Buyer** | The end-user who performs actions such as searching for products, viewing details, placing orders, making payments and submitting reviews. |
| **Seller** | A business partner who lists products for sale, manages inventory, processes orders, and interacts with Buyers. |
| **Administrator (Admin)** | A system manager responsible for overall platform governance, content moderation, user management, system configuration, and viewing aggregate reports. |
| **Support Staff** | A user who handles inquiries, complaints, and disputes from both Buyers and Sellers. |
| **External System** | Third-party partner systems, such as payment gateways and shipping carriers. |

   4. ## **High-Level Logical Architecture** {#high-level-logical-architecture}

![][image2]

5. ## **Component Diagram** {#component-diagram}

![][image3]

6. ## **Configurations List** {#configurations-list}

This table defines the configurations that can be used in the system. It can be updated or added more configuration in the future.

| Configuration name | Description | Default value |
| ----- | ----- | ----- |
| SYSTEM\_ENV | System environment (DEV / STAGING / PROD) | DEV |
| SYSTEM\_TIMEZONE | System default time zone | UTC |
| SESSION\_TIMEOUT\_MINUTES | User session timeout | 30 |
| MAX\_LOGIN\_ATTEMPTS | Maximum failed login attempts | 5 |
| PASSWORD\_POLICY | Password validation rules | STANDARD |
| ACCESS\_TOKEN\_EXPIRY\_MINUTES | Access token expiration time | 60 |
| ALLOW\_SELF\_REGISTRATION | Allow users to self‑register | true |
| DEFAULT\_USER\_ROLE | Default role assigned to new users | USER |
| USER\_SOFT\_DELETE | Use soft delete for user accounts | true |
| DEFAULT\_ROLE\_PRIVILEGES | Default privileges for new roles | READ\_ONLY |
| PRODUCT\_STATUSES | Supported product statuses | DRAFT, ACTIVE, INACTIVE |
| MAX\_PRODUCT\_IMAGES | Maximum images per product | 5 |
| ALLOW\_PRODUCT\_DELETE\_WITH\_ORDER | Allow deleting product with orders | false |
| PRODUCT\_AUCTION\_ENABLED | Allow products to be listed in auctions | true |
| CATEGORY\_MAX\_LEVEL | Maximum category hierarchy depth | 3 |
| ALLOW\_CATEGORY\_DELETE\_WITH\_PRODUCT | Allow deleting category with products | false |
| CATEGORY\_DEFAULT\_SORT | Default category sort order | NAME\_ASC |
| MAX\_ACTIVE\_CART\_PER\_USER | Maximum active cart per user | 1 |
| CART\_EXPIRATION\_DAYS | Cart expiration time | 7 |
| ALLOW\_GUEST\_CART | Allow guest users to have carts | true |
| CART\_MERGE\_ON\_LOGIN | Merge guest cart on login | true |
| CHECKOUT\_PRICE\_REVALIDATION | Recalculate price during checkout | true |
| CHECKOUT\_TIMEOUT\_MINUTES | Checkout timeout | 15 |
| ORDER\_IDEMPOTENCY\_ENABLED | Enable idempotent order creation | true |
| PAYMENT\_PROVIDER | Payment gateway provider | STRIPE |
| PAYMENT\_RETRY\_LIMIT | Maximum payment retries attempts | 3 |
| PAYMENT\_CALLBACK\_TIMEOUT\_MINUTES | Payment callback timeout | 10 |
| PAYMENT\_IDEMPOTENCY\_WINDOW\_MINUTES | Idempotency window for callbacks | 60 |
| AUCTION\_MIN\_DURATION\_MINUTES | Minimum auction duration | 60 |
| AUCTION\_MAX\_DURATION\_HOURS | Maximum auction duration | 168 |
| DEFAULT\_BID\_INCREMENT | Default bid increment value | 10 |
| MAX\_ACTIVE\_AUCTIONS\_PER\_SELLER | Max active auctions per seller | 5 |
| ANTI\_SNIPING\_ENABLED | Enable anti‑sniping | true |
| ANTI\_SNIPING\_EXTENSION\_MINUTES | Extend auction if bid placed near end | 5 |
| AUCTION\_PAYMENT\_DEADLINE\_HOURS | Payment deadline for auction winner | 24 |
| DEFAULT\_WAREHOUSE\_ID | Default warehouse identifier | WH\_001 |
| INVENTORY\_RESERVATION\_TIMEOUT\_MINUTES | Inventory reservation timeout | 30 |
| ALLOW\_OVERSELL | Allow overselling inventory | false |
| MAX\_WAREHOUSES\_PER\_ORDER | Max warehouses per order | 2 |
| SUPPORTED\_CARRIERS | Supported shipping carriers | GHN, GHTK |
| DEFAULT\_CARRIER | Default shipping carrier | GHN |
| SHIPPING\_API\_TIMEOUT\_MS | Carrier API timeout | 3000 |
| SHIPPING\_RETRY\_LIMIT | Shipping requests retry limit | 3 |
| FREE\_SHIPPING\_THRESHOLD | Order amount for free shipping | 100 |
| EMAIL\_NOTIFICATION\_ENABLED | Enable email notifications | true |
| PUSH\_NOTIFICATION\_ENABLED | Enable push notifications | true |
| SMS\_NOTIFICATION\_ENABLED | Enable SMS notifications | false |
| NOTIFICATION\_RETRY\_LIMIT | Notification retries attempts | 3 |
| TRANSACTIONAL\_NOTIFICATION\_MANDATORY | Transactional notifications mandatory | true |
| MIN\_REPUTATION\_TO\_BID | Minimum reputation score to bid | 40 |
| MIN\_REPUTATION\_TO\_SELL | Minimum reputation score to create auction | 50 |
| TRUST\_LEVEL\_THRESHOLDS | Trust level score thresholds | CONFIGURED |
| PAYMENT\_TIMEOUT\_PENALTY\_SCORE | Penalty score for payment timeout | 10 |
| FEATURE\_AUCTION\_ENABLED | Enable auction feature | true |
| FEATURE\_MULTI\_WAREHOUSE\_ENABLED | Enable multi‑warehouse support | false |
| FEATURE\_SMS\_NOTIFICATION\_ENABLED | Enable SMS notifications | false |
| FEATURE\_REPUTATION\_ENFORCEMENT | Enable reputation enforcement | true |

7. ## **Privileges List** {#privileges-list}

| Privilege | Description | Admin | Seller | Buyer | Support Staff |
| ----- | ----- | :---: | :---: | :---: | :---: |
| AUTH.LOGIN | Login to the system | X | X | X | X |
| AUTH.LOGOUT | Logout from the system | X | X | X | X |
| PROFILE.VIEW | View own profile | X | X | X | X |
| PROFILE.UPDATE | Update own profile | X | X | X | X |
| PROFILE.CHANGE\_PASSWORD | Change own password | X | X | X | X |
| PROFILE.RESET\_PASSWORD | Reset forgotten password | X | X | X | X |
| USER.CREATE | Create user account | X |  |  |  |
| USER.UPDATE | Update user information | X |  |  | X |
| USER.DELETE | Delete user account | X |  |  |  |
| USER.VIEW | View user details | X |  |  | X |
| USER.LIST | View user list | X |  |  | X |
| USER.CHANGE\_PASSWORD | Change user password | X |  |  |  |
| USER.REPUTATION.VIEW | View user reputation | X |  |  | X |
| USER.REPUTATION.ADJUST | Adjust user reputation | X |  |  |  |
| ROLE.CREATE | Create role | X |  |  |  |
| ROLE.UPDATE | Update role | X |  |  |  |
| ROLE.DELETE | Delete role | X |  |  |  |
| ROLE.VIEW | View role details | X |  |  | X |
| ROLE.LIST | View role list | X |  |  | X |
| PRODUCT.CREATE | Create product | X | X |  |  |
| PRODUCT.UPDATE | Update product | X | X |  |  |
| PRODUCT.DELETE | Delete product | X | X |  |  |
| PRODUCT.VIEW | View product details | X | X | X | X |
| PRODUCT.LIST | View product list | X | X | X | X |
| PRODUCT.SEARCH | Search products | X | X | X | X |
| CATEGORY.CREATE | Create category | X |  |  |  |
| CATEGORY.UPDATE | Update category | X |  |  |  |
| CATEGORY.DELETE | Delete category | X |  |  |  |
| CATEGORY.VIEW | View category details | X | X | X | X |
| CATEGORY.LIST | View category list | X | X | X | X |
| CART.CREATE | Create shopping cart |  |  | X |  |
| CART.UPDATE | Update cart items |  |  | X |  |
| CART.REMOVE\_ITEM | Remove cart item |  |  | X |  |
| CART.VIEW | View shopping cart |  |  | X |  |
| CHECKOUT.START | Start checkout process |  |  | X |  |
| ORDER.CREATE | Create order |  |  | X |  |
| ORDER.CANCEL | Cancel order | X |  | X | X |
| ORDER.VIEW | View order details | X | X | X | X |
| ORDER.LIST | View order list/history | X | X | X | X |
| ORDER.REFUND | Request or process refund | X |  |  | X |
| AUCTION.CREATE | Create auction | X | X |  |  |
| AUCTION.UPDATE | Update auction configuration | X | X |  |  |
| AUCTION.CANCEL | Cancel auction | X | X |  |  |
| AUCTION.ADMIN\_CANCEL | Admin force cancel auction | X |  |  |  |
| AUCTION.VIEW | View auction details | X | X | X | X |
| AUCTION.LIST | View auction list | X | X | X | X |
| AUCTION.BID | Place bid |  |  | X |  |
| AUCTION.VIEW\_BID\_HISTORY | View bid history | X | X | X | X |
| AUCTION.REVIEW | Review auction submitted for approval | X |  |  | X |
| AUCTION.APPROVE | Approve reviewed auction | X |  |  | X |
| AUCTION.REJECT | Reject reviewed auction | X |  |  | X |
| SHIPPING.QUOTE | Get shipping fee quote | X | X | X | X |
| SHIPPING.CREATE\_SHIPMENT | Create shipment | X |  |  | X |
| SHIPPING.VIEW\_SHIPMENT | View shipment details | X | X | X | X |
| SHIPPING.UPDATE\_STATUS | Update shipment status | X |  |  | X |
| SHIPPING.MANUAL\_OVERRIDE | Manual shipment override | X |  |  | X |
| REPUTATION.VIEW | View reputation summary | X | X | X | X |
| REPUTATION.RATE | Rate transaction partner |  | X | X |  |
| REPUTATION.PENALTY.VIEW | View penalty history | X |  |  | X |
| REPUTATION.PENALTY.APPLY | Apply reputation penalty | X |  |  |  |
| NOTIFICATION.VIEW | View notification history | X | X | X | X |
| NOTIFICATION.MANAGE\_PREFERENCE | Manage notification preferences |  | X | X |  |
| EVENT\_LOG.VIEW | View event log list | X |  |  | X |
| EVENT\_LOG.VIEW\_DETAIL | View event log details | X |  |  | X |
| AUDIT\_LOG.VIEW | View audit logs | X |  |  |  |
| SYSTEM.CONFIG.VIEW | View system configuration | X |  |  |  |
| SYSTEM.CONFIG.UPDATE | Update system configuration | X |  |  |  |
| SYSTEM.HEALTH.VIEW | View system health status | X |  |  | X |

   8. ## **Event Message Table** {#event-message-table}

| Event Id | Description |
| ----- | ----- |
| UserRegistered | A new user account has been successfully created |
| UserUpdated | User information has been updated |
| UserDeleted | A user account has been deleted |
| UserPasswordChanged | A user password has been changed |
| UserPasswordReset | A user password has been reset via forgot‑password process |
| UserLoggedIn | A user has successfully logged into the system |
| UserLoggedOut | A user has logged out of the system |
| UserRoleAssigned | A role has been assigned or updated for a user |
| ProductCreated | A new product has been created |
| ProductUpdated | Product information has been updated |
| ProductDeleted | A product has been deleted |
| ProductStatusChanged | Product status has been changed |
| CategoryCreated | A new category has been created |
| CategoryUpdated | Category information has been updated |
| CategoryDeleted | A category has been deleted |
| CartCreated | A shopping cart has been created |
| CartItemAdded | An item has been added to the cart |
| CartItemUpdated | A cart item has been updated |
| CartItemRemoved | An item has been removed from the cart |
| CartExpired | A shopping cart has expired |
| CheckoutStarted | Checkout process has been initiated |
| OrderCreated | An order has been created |
| OrderCancelled | An order has been cancelled |
| OrderPaid | An order payment has been completed successfully |
| OrderPaymentFailed | An order payment has failed |
| OrderCompleted | An order has been completed |
| OrderRefundRequested | A refund has been requested |
| OrderRefundCompleted | A refund has been completed |
| AuctionCreated | A new auction has been created |
| AuctionApproved | An auction has been approved by staff and scheduled |
| AuctionScheduled | An auction has been scheduled |
| AuctionStarted | An auction has started |
| BidPlaced | A bid has been placed on an auction |
| Outbid | A bidder has been outbid |
| AuctionCancelled | An auction has been cancelled |
| AuctionEnded | An auction has ended |
| AuctionWon | An auction has been won by a bidder |
| AuctionFailed | An auction has ended without a winner |
| AuctionPaymentTimeout | Auction winner failed to pay within the allowed time |
| AuctionSettled | Auction settlement has been finalized |
| InventoryChecked | Inventory availability has been checked |
| InventoryReserved | Inventory has been reserved |
| InventoryReleased | Reserved inventory has been released |
| InventoryCommitted | Inventory has been committed (OUT) |
| InventoryAdjusted | Inventory quantity has been adjusted |
| InventoryReservationExpired | Inventory reservation has expired |
| ShippingQuoteRequested | Shipping fee quotation has been requested |
| ShipmentCreated | A shipment has been created |
| ShipmentPickedUp | A shipment has been picked up |
| ShipmentInTransit | A shipment is in transit |
| ShipmentDelivered | A shipment has been delivered |
| ShipmentFailed | Shipment delivery has failed |
| ShipmentReturned | Shipment has been returned |
| NotificationCreated | A notification has been created |
| NotificationSent | A notification has been sent |
| NotificationFailed | A notification delivery has failed |
| UserRated | A user has been rated |
| ReputationScoreUpdated | User reputation score has been updated |
| ReputationPenaltyApplied | A reputation penalty has been applied |
| TrustLevelChanged | User trust level has changed |
| SystemConfigUpdated | System configuration has been updated |
| SystemHealthCheckFailed | A system health check has failed |
| SystemHealthCheckRecovered | A system health check has recovered |
| MessageBrokerUnavailable | Message broker is unavailable |
| MessageBrokerRecovered | Message broker has recovered |

3. # **Software Requirements Specification** {#software-requirements-specification}

   1. ## **User Service** {#user-service}

      1. ### **Identity and Access Management** {#identity-and-access-management}

         1. #### **Users Management**

            1. ##### **Create User**

The application needs to provide a function that allows users to create new user accounts. When selecting the “Create New User” option, users must enter required information including email, phone number, full name, identify number, gender, address, date of birth, and password. The system must validate the input data before creating the account. If the data is missing or invalid, the system should notify the user. If all data is valid, the system will create the new user account and record the action

2. ##### **Update User**

The application needs to provide a function that allows users to update existing user information. By selecting the “Update User Information” option, users are required to enter updated information including full name, date of birth, gender, address, and email. The system must validate the input data before processing the update request. If any required information is missing or invalid, the system should notify the user and prevent the update. If all information is valid, the system will update the user’s information in the database and record the action for audit and tracking purposes.

3. ##### **Get list of Users**

The application needs to provide a function that allows users to view a list of users in the system. Users should be able to search for user information, apply filters based on selected criteria, and sort the list using the available columns. The system shall display the user list based on the applied search, filter, and sorting options. By default, the list should be sorted by full name. Each user record displayed in the list should include full name, email, phone number, identify number, gender, address, and date of birth. If there is no user data available, the system shall display a “No Data” message instead of an empty list.

4. ##### **Delete User**

The application needs to provide a function that allows an administrator or manager to delete a selected user account from the system. When a user account is selected for deletion, the system shall process the delete request. If the account exists and has not been deleted previously, the system shall remove the user account and provide a confirmation of the action. The system shall record the deletion event for audit and tracking purposes, including information about who performed the action. If the user account does not exist or has already been deleted, the system shall notify the administrator or manager and prevent the deletion.

5. ##### **View User Information**

The application needs to provide a function that allows an administrator or manager to view detailed information of a specific user account. When a user account is selected for viewing, the system shall retrieve and display the corresponding user information. The system shall only allow the information to be displayed if the user account exists and has not been deleted. If the requested user account cannot be found or is not available, the system shall notify the user accordingly.

6. ##### **Change password**

The application needs to provide a function that allows a user to change the password of a user account. When the password change function is initiated, the user is required to enter a new password. The system shall validate the password change request before processing it. If the new password is the same as the current password or does not meet the required password rules, the system shall notify the user and prevent the change. If the password change is valid, the system shall update the password in the database and record the action for audit and tracking purposes, including information about who performed the change and when it occurred.

2. #### **Roles Management**

   1. ##### **Create Role**

The application needs to provide a function that allows users to create a new role in the system. When creating a role, users are required to provide role name, role code, and role description, and may assign privileges to the role or allow the role to use default read‑only privileges. The system shall validate the provided information before processing the request. If a role with the same role code already exists or any required information is invalid, the system shall notify the user and prevent the role from being created. If all information is valid, the system shall create the new role in the database and confirm that the role has been created successfully.

2. ##### **Update Role**

The application needs to provide a function that allows users to update an existing role in the system. When updating a role, users are required to provide role name, role description, and privileges. The system shall validate the provided information before processing the update request. If any required information is invalid, the system shall notify the user and prevent the update. If all information is valid, the system shall update the role information in the database, confirm the successful update, and record the change for audit and tracking purposes, including details of the modified fields and the user who performed the action.

3. ##### **Get list of Roles**

The application needs to provide a function that allows users to view a list of roles in the system. Users should be able to search for role information, apply filters, and sort the list using the available columns. By default, the list shall be sorted by role name. Each role record displayed shall include role name, role code, role description, and privileges. If there is no role data available, the system shall display a “No Data” message instead of an empty list.

4. ##### **Delete Role**

The application needs to provide a function that allows users to delete a selected role from the system. When a role is selected for deletion, the system shall process the delete request. If the role exists and has not been deleted previously, the system shall remove the role and confirm that the deletion was successful. If the role cannot be found or has already been deleted, the system shall notify the user and prevent the deletion. The system shall record the deletion event for audit and tracking purposes, including information about the deleted role and the user who performed the action.

3. #### **Authentication/Authorize**

   1. ##### **Login**

The application needs to provide a login function that allows users to access the system by entering their username and password. The system shall authenticate the provided credentials before granting access. If the user account exists and the credentials are valid, the system shall allow the user to log in and redirect the user to the homepage. If the authentication fails due to invalid credentials or a non‑existent account, the system shall notify the user that the login attempt was unsuccessful.

2. ##### **Logout**

The application needs to provide a function that allows users to log out of the system. When a logout request is initiated, the system shall validate the current user session before processing the request. If the session is valid, the system shall clear the session information, end the user’s access, and redirect the user to the login page. If the session cannot be validated or the logout process cannot be completed, the system shall notify the user accordingly.

3. ##### **Forget password**

The application needs to provide a function that allows users to reset their password if they forget it. When initiating the password reset process, users are required to provide their registered email address. The system shall validate the provided email before allowing the password reset to proceed. If the email is associated with an existing account, the user shall be allowed to create a new password. The system shall update the password if the new password is valid and confirm the successful change. If the provided email does not exist in the system or the new password is invalid, the system shall notify the user accordingly. The system shall record the password reset event for audit and tracking purposes.

2. ### **Reputation** {#reputation}

   1. #### **Rating & Review**

The system shall allow users to rate and review each other after a successful transaction. A seller shall be able to rate a buyer, and a buyer shall be able to rate a seller. Rating actions shall only be allowed after a completed order or a successfully ended auction. Each transaction shall allow at most one rating from each party, and users shall not be allowed to rate themselves. Rating information may include a score and an optional comment and shall be recorded with the time of submission.

2. #### **Reputation Score & Trust Level**

The system shall calculate a reputation score for each user based on aggregated factors such as ratings, transaction outcomes, penalties, and system activity. Based on the reputation score, the system shall assign a trust level to the user. Trust levels shall be used to determine user eligibility for certain actions and to influence how users are presented within the system.

3. #### **Transaction Reputation Summary**

The system shall maintain a summarized view of each user’s transaction history for reputation purposes. This summary shall include aggregated counts of transactions, successful and failed activities, and auction outcomes, without exposing full transaction details.

4. #### **Rule Enforcement Based on Reputation**

The system shall apply business rules based on a user’s reputation and trust level. Reputation checks shall be performed when users attempt to perform restricted actions such as bidding, creating auctions, or completing transactions. Depending on reputation status, the system may limit user capabilities, enforce additional requirements, or restrict access to certain features.

5. #### **Penalty & Violation Handling**

The system shall track violations and negative behaviours related to auction and commerce activities. Recorded penalties shall impact the user’s reputation score and trust level. Based on penalty severity or frequency, the system may temporarily restrict or suspend specific user actions.

6. #### **Reputation Visibility**

The system shall provide visibility of reputation information at different levels. Public users shall be able to view high‑level reputation indicators of other users. Administrators shall be able to view detailed reputation information, including rating history, penalties, and system‑calculated reputation data, and may adjust reputation values when required.

7. #### **Dispute Consideration**

The system shall support the association of disputes with reputation records. Ratings involved in disputes may be flagged and adjusted based on dispute outcomes.

8. #### **Audit & Tracking**

All reputation‑related actions, including ratings, penalties, adjustments, and reputation changes, shall be recorded for audit and tracking purposes.

2. ## **Notification Service** {#notification-service}

   1. ### **Event Logs Management** {#event-logs-management}

      1. #### **Add New Event Log**

The system needs to provide an automated event logging function. Whenever a new event message is published, the system shall automatically capture the event and create a corresponding event log record. The event log shall be stored in the database and must accurately reflect the content of the published event message. This process shall be executed automatically by the system without user interaction, and the successful insertion of the event log shall ensure the integrity and traceability of system events.

2. #### **View List Event Logs**

The application needs to provide a function that allows users to view a list of event logs in the system. Users shall be able to search for event log information, apply filters, and sort the list using the available columns. By default, the event logs shall be displayed in order of the most recent events. Each event log record displayed shall include action, event log message, and operator information. If no event log data is available or the search returns no results, the system shall display an empty list with a “No Data” message.

3. #### **View Event Log’s Detail**

The application needs to provide a function that allows users to view detailed information of a selected event log. When an event log is requested, the system shall retrieve and display the corresponding log details. The system shall only allow the event log information to be displayed if the log exists and has not been deleted. If the requested event log cannot be found or is not available, the system shall notify the user accordingly.

2. ### **Health Check** {#health-check}

   1. #### **Message Broker Health Check**

The system needs to provide an automated mechanism to continuously monitor the health and operational status of configured Message Broker(s). The system shall perform periodic health checks to verify broker availability and connectivity. If a broker becomes unresponsive, the system shall retry the check and, upon confirmed failure, record an error event with relevant details for monitoring and troubleshooting purposes. When the broker recovers, the system shall record a corresponding restoration event. During broker unavailability, operations that depend on the Message Broker shall be paused, while other system functions shall continue to operate normally. All monitoring activities and events shall be logged to ensure reliability, traceability, and ongoing system stability. 

 

3. ### **Notification** {#notification}

   1. #### **Notification Channels**

The system needs to provide notification delivery through supported channels. In the MVP phase, the system shall support email and push notifications. Email notifications shall be used to deliver transactional and system messages, while push notifications shall be used for real‑time auction and order updates.

2. #### **Event-Driven Notification Trigger**

The system needs to generate notifications based on events published by other system services. When a supported event occurs, the system shall receive the event and determine whether notifications should be created for that event. A single event may result in one or more notifications delivered through different channels.

3. #### **User Notification Preferences**

The system needs to allow users to manage their notification preferences. Users shall be able to enable or disable specific notification types and delivery channels. Transactional notifications related to orders and payments shall always be delivered and cannot be fully disabled. New users shall be assigned default notification preferences, which may be updated later.

4. #### **Notification Delivery & Retry Handling**

The system needs to manage the delivery of notifications and track their delivery status. Notifications may have different delivery states, and the system shall retry delivery for temporary failures according to defined rules. Notifications that fail due to non‑recoverable errors shall not be retried.

5. #### **Notification History**

The system needs to store a history of notifications sent to users. The system shall record notification details such as type, content, delivery time, and status. Users shall be able to view their notification history within the application.

6. #### **Notification Logging & Audit**

The system needs to log notification‑related activities for monitoring and audit purposes. Logged information shall include notification creation, delivery attempts, failures, retries, and final delivery status.

3. ## **Catalog Service** {#catalog-service}

   1. ### **Product Management** {#product-management}

      1. #### **Create Product**

The system needs to provide a function that allows users to create a new product. When creating a product, users shall provide required product information. The system shall validate the provided information before creating the product. If the information is valid, the system shall create the product with an initial status and store it in the system. If the information is invalid, the system shall notify the user accordingly.

2. #### **Update Product**

The system needs to provide a function that allows users to update existing product information. When a product is updated, the system shall validate the updated information before applying the changes. If the update is valid, the system shall save the updated product information. If the update fails or contains invalid data, the system shall notify the user accordingly.

3. #### **Delete Product**

The system needs to provide a function that allows users to delete a selected product. When a delete request is made, the system shall process the request and remove the product if it exists and is eligible for deletion. If the product cannot be found or cannot be deleted, the system shall notify the user accordingly.

4. #### **View Product**

The system needs to provide a function that allows users to view detailed information of a selected product. When a product is requested, the system shall retrieve and display the product information if the product exists and is available. If the product cannot be found, the system shall notify the user accordingly.

5. #### **Get list of Products**

The system needs to provide a function that allows users to view a list of products in the system. Users shall be able to search, filter, and sort products using available criteria. The system shall display product information accordingly. If no product data is available, the system shall display a “No Data” message.

2. ### **Category Management** {#category-management}

   1. #### **Create Category**

The system needs to provide a function that allows users to create a new product category. When creating a category, users shall provide required category information. The system shall validate the information before creating the category. If the information is valid, the system shall create the category and store it in the system.

2. #### **Update Category**

The system needs to provide a function that allows users to update an existing category. The system shall validate updated category information before applying changes. If the update is valid, the system shall save the updated category information. If the update fails, the system shall notify the user accordingly.

3. #### **Delete Category**

The system needs to provide a function that allows users to delete a selected category. When a category deletion is requested, the system shall process the request if the category exists and is eligible for deletion. If the category cannot be found or cannot be deleted, the system shall notify the user accordingly.

4. #### **View Category**

The system needs to provide a function that allows users to view detailed information of a selected category. When a category is requested, the system shall retrieve and display category information if it exists. If the category cannot be found, the system shall notify the user accordingly.

5. #### **Get list of Categories**

The system needs to provide a function that allows users to view a list of categories. The system shall display categories in a structured manner and may support searching, filtering, or hierarchical navigation. If no category data is available, the system shall display a “No Data” message.

3. ### **Search & Discovery** {#search-&-discovery}

   1. #### **Product Search**

The system needs to provide a function that allows users to search for products in the system. Users shall be able to search for products based on available criteria such as product name, category, or price. The system shall return matching products based on the search criteria provided.

2. #### **Product Filter & Sort**

The system needs to provide a function that allows users to refine product search results. Users shall be able to apply filters and sorting options to product search results based on available attributes. The system shall display products according to the selected filter and sorting options.

3. #### **Product Discovery**

The system needs to provide a function that allows users to browse and discover products. The system shall present products based on predefined or dynamic discovery rules, such as popularity or auction timing, to help users explore available products.

4. ## **Commerce Services** {#commerce-services}

   1. ### **Shopping Cart** {#shopping-cart}

      1. #### **Cart Lifecycle**

The system needs to provide a shopping cart function for users. Each user shall have at most one active shopping cart at a time. The system shall automatically create a cart when needed and may expire an inactive cart after a defined period of time.

2. #### **Add Item to Cart**

The system needs to allow users to add products to their shopping cart. Before adding an item, the system shall validate that the product exists and that the requested quantity is valid. If validation passes, the product shall be added to the cart.

3. #### **Update Cart Item**

The system needs to allow users to update items in their shopping cart. Users shall be able to modify item quantities. The system shall validate the update before applying the changes and notify the user if the update is not valid.

4. #### **Remove Cart Item**

The system needs to allow users to remove items from their shopping cart. When an item is removed, the system shall update the cart accordingly.

5. #### **Cart Price Calculation**

The system needs to calculate cart pricing information. The cart shall include calculated values such as subtotal, taxes, discounts, and estimated shipping fees. Final pricing shall be recalculated during checkout.

6. #### **Cart Validation**

The system needs to validate the shopping cart before checkout. Validation shall include checks to ensure products are still available, active, and that pricing information remains valid. If the cart is not valid, the system shall notify the user.

2. ### **Checkout & Payment** {#checkout-&-payment}

   1. #### **Checkout Process**

The system needs to provide a checkout process that allows users to submit their cart for order creation. During checkout, users shall provide required information such as shipping address and payment method. The system shall present a final confirmation of pricing before proceeding.

2. #### **Payment Initiation**

The system needs to initiate a payment request for an order. Payment requests shall be associated with a specific order and may be processed through supported payment methods.

3. #### **Payment Confirmation**

The system needs to process payment confirmation responses. Payment results may include successful, failed, or pending outcomes. Payment processing shall be handled in an idempotent manner to prevent duplicate processing.

4. #### **Order Cancellation & Refund**

The system needs to allow eligible orders to be cancelled. When an order is cancelled after payment, the system shall initiate a refund process and track refund status.

3. ### **Order Management** {#order-management}

   1. #### **Order Creation**

The system needs to create orders based on completed checkout or valid auction results. Each order shall be assigned a unique identifier and shall store snapshot information of products and pricing at the time of order creation.

2. #### **Order Status Management**

The system needs to manage order status throughout the order lifecycle. Orders shall transition through defined statuses based on business events. Status transitions shall follow consistency rules defined by the system.

3. #### **Order Tracking**

The system needs to allow users to view detailed information of their orders. Order details shall include items, pricing, current status, and status history for tracking purposes.

4. #### **Order History**

The system needs to allow users to view a list of their past orders. Users shall be able to filter orders based on available criteria such as status or time period. If no order data is available, the system shall display a “No Data” message.

5. #### **Admin Order Management**

The system needs to provide administrators with the ability to view and manage all orders. Administrators may update order status within allowed limits and handle exceptional order cases.

6. #### **Invoice & Receipt Generation**

The system needs to generate invoices or receipts for completed orders. Generated documents shall be sent to the notification system for delivery to users.

7. #### **Idempotency Handling**

The system needs to ensure idempotent processing for critical operations, including order creation, payment confirmation, and refund requests.

8. #### **Consistence Enforcement**

The system needs to enforce consistency rules across order and payment processing. Successful payments shall result in paid orders, and failed payments shall not mark orders as paid. Auction‑based orders shall only be created from valid and completed auction results.

5. ## **Auction Services** {#auction-services}

   1. ### **Auction Management** {#auction-management}

      1. #### **Create Auction**

The system needs to provide a function that allows a seller to create a new auction for a product. When creating an auction, required information such as product identifier, seller identifier, starting price, bid increment, and auction start and end times shall be provided. The system shall validate seller eligibility, product validity, and ensure that no active auction already exists for the same product before creating the auction.

2. #### **Configure Auction**

The system needs to allow configuration of auction parameters, including starting price, bid increment, and auction duration. Auction configuration shall only be allowed before the auction starts. Once an auction has begun, its configuration shall no longer be editable.

3. #### **Auction Lifecycle Management**

The system needs to manage the lifecycle of an auction through predefined states. Auctions shall automatically transition to active status at the configured start time and shall automatically end when the configured end time is reached. The system shall prevent invalid state transitions.

4. #### **Auction Visibility & Access Control**

The system needs to control auction visibility and access. Auctions may be public or restricted. The system shall enforce rules that determine which users can view or participate in an auction.

5. #### **Auction Eligibility Validation**

The system needs to validate auction eligibility before allowing an auction to start. Validation rules may include seller status, seller reputation, and system‑defined auction limits. Auctions that do not meet eligibility requirements shall not be activated.

6. #### **Cancel Auction**

   1. ##### **Auction Cancellation Eligibility**

The system needs to determine whether an auction is eligible for cancellation. Cancellation eligibility shall be evaluated based on the current auction status and defined business rules. Auctions that are not eligible for cancellation shall not be cancelled.

2. ##### **Cancel Auction Processing**

The system needs to process auction cancellation requests. When an eligible auction is cancelled, the system shall update the auction status to cancelled and ensure that no further bidding activities are allowed.

3. ##### **Cancel Auction Event Emission**

The system needs to emit an auction cancellation event when an auction is successfully cancelled. The event shall be published for other services to handle any required follow‑up actions.

4. ##### **Cancel Auction Consistency Handling**

The system needs to ensure consistency during auction cancellation. Once an auction is cancelled, the system shall prevent conflicting operations such as bid placement or auction settlement from occurring.

5. ##### **Cancel Auction Audit Tracking**

The system needs to record auction cancellation activities for tracking and audit purposes. Recorded information shall include the auction identifier, cancellation time, and the actor who initiated the cancellation.

6. ##### **Admin Cancel Auction**

The system needs to provide a function that allows an administrator to cancel an auction. When an administrator initiates an auction cancellation, the system shall validate that the auction exists. If the cancellation is processed successfully, the system shall update the auction status to cancelled and prevent any further bidding or settlement activities for that auction. The system shall emit an auction cancellation event indicating that the cancellation was performed by an administrator. The system shall record the action for audit and tracking purposes

2. ### **Bidding**  {#bidding}

   1. #### **Place Bid**

The system needs to allow users to place bids on active auctions. Before accepting a bid, the system shall validate that the auction is active, the bid amount meets minimum bid rules, and the bidder is eligible to participate. Bid placement shall be processed atomically to ensure correctness.

2. #### **Bid Concurrency Hanlding**

The system needs to handle concurrent bid submissions. The system shall ensure that the highest valid bid is consistently recorded and that valid bids are not lost during concurrent processing.

3. #### **Bid History Management**

The system needs to record bid history for auctions. Each bid record shall include bidder information, bid amount, and time of placement. Bid history may be displayed according to visibility rules defined by the system.

4. #### **Outbid Detection & Event Emission**

The system needs to detect when an existing bidder is outbid. When an outbid occurs, the system shall emit an event to notify other services that an outbid has happened.

5. #### **Anti-Sniping Handling**

The system may extend an auction’s end time when bids are placed within a defined time window near the auction end. The system shall enforce limits on auction extensions according to defined rules.

3. ### **Auction Settlement** {#auction-settlement}

   1. #### **Auction End Processing**

The system needs to process auction completion when the auction end time is reached. Once an auction ends, the system shall lock the auction and prevent any further bids from being accepted.

2. #### **Winner Determination**

The system needs to determine the winning bidder when an auction ends. The highest valid bid shall be selected as the winner. If no valid bids exist, the auction shall be marked as unsuccessful.

3. #### **Auction Result Settlement**

The system needs to settle the auction outcome. For successful auctions, the system shall emit an event indicating that the auction has been won. For unsuccessful auctions, the system shall emit an event indicating failure.

4. #### **Order Creation Trigger**

The system needs to send auction settlement information to the commerce service. Settlement data shall include product information, final price, buyer information, and seller information. The auction service shall not create orders directly.

5. #### **Payment Deadline Enforcement**

The system needs to enforce payment deadlines for auction winners. If payment is not completed within the allowed time window, the system shall emit a payment timeout event and apply reputation penalties according to defined rules.

6. #### **Settlement Finalization**

The system needs to finalize auction settlement. Finalization shall include recording the winner, final price, settlement time, and marking the auction as settled.

7. #### **Idempotent Processing**

The system needs to ensure idempotent processing for critical auction operations, including bid placement, auction ending, and settlement processing.

8. #### **Consistency Guarantees**

The system needs to enforce consistency rules within the auction domain. Each auction shall have at most one winner. Once an auction ends, no additional bids shall be accepted. Settlement processing shall occur exactly once.

9. #### **Event Emission**

The system needs to emit domain events to support integration with other services. Events may include auction start, bid placement, outbid notifications, auction completion, and auction settlement results.

6. ## **Fulfillment Service** {#fulfillment-service}

   1. ### **Inventory/Warehouse**  {#inventory/warehouse}

      1. #### **SKU-based Inventory Management**

The system needs to manage inventory at the SKU level. Inventory shall be tracked per SKU and per warehouse. Product‑level inventory management shall not be supported.

2. #### **Inventory Record Management**

The system needs to maintain inventory records for each SKU and warehouse combination. Each inventory record shall reflect total quantity, available quantity, reserved quantity, and unavailable quantity. Available quantity shall be derived from the inventory state.

3. #### **Inventory Reservation**

The system needs to support inventory reservation. Inventory shall be reserved when requested by other services, such as during checkout or after an auction ends. Reservation requests shall include SKU, warehouse, quantity, reference information, and expiration time.

4. #### **Reservation Validation & Timeout**

The system needs to validate inventory reservations before applying them. Reservations shall not exceed available inventory. Reservations shall automatically expire and be released if not confirmed within the allowed time window.

5. #### **Reservation Release**

The system needs to release reserved inventory when reservation conditions are no longer met. Released inventory shall be returned to available inventory.

6. #### **Reservation Consistency Handling**

The system needs to ensure that inventory reservation is processed atomically. The system shall prevent overselling and maintain consistency under concurrent reservation requests.

7. #### **Warehouse Management**

The system needs to support one or more warehouses. Each warehouse shall represent a physical or third‑party storage location. Inventory shall be tracked separately per warehouse.

8. #### **Warehouse Selection**

The system needs to determine which warehouse(s) should be used to fulfill inventory requests. Warehouse selection shall follow defined rules. In the MVP phase, a fixed warehouse may be used.

9. #### **Stock Allocation**

The system needs to allocate inventory for orders. A single order may be fulfilled from one or multiple warehouses based on inventory availability and allocation rules.

10. #### **Inventory Movement Processing**

The system needs to process inventory movements. Movement types may include inventory intake, reservation, release, shipment, and adjustment. Each movement shall update inventory state accordingly.

11. #### **Inventory Ledger**

The system needs to maintain an immutable inventory ledger. Every inventory movement shall be recorded with timestamp, reference information, and movement type. Ledger records shall not be modified once created.

12. #### **Pick Process**

The system needs to support picking reserved inventory for fulfilment. Pick processing shall reduce reserved inventory and prepare inventory for shipment.

13. #### **Pack & Ship Support**

The system needs to support inventory updates during packing and shipping processes. Inventory state shall be updated when shipment actions occur.

14. #### **Inventory Update Rules**

The system needs to update inventory based on business events such as payment success, payment failure, order cancellation, and shipment completion. Inventory updates shall follow defined consistency rules.

15. #### **Auction Inventory Reservation**

The system needs to support inventory reservation for auction listings. Inventory may be reserved when an auction is created to prevent overselling.

16. #### **Auction Settlement Inventory Handling**

The system needs to handle inventory updates when an auction is settled. Reserved inventory shall be committed for successful auctions or released for unsuccessful auctions.

17. #### **Idempotent Inventory Operations**

The system needs to support idempotent processing for critical inventory operations, including reservation, release, and commit.

18. #### **Inventory Consistency Enforcement**

The system needs to enforce consistency rules to ensure that inventory states remain accurate across concurrent operations and service interactions.

2. ### **Shipping & Logistics** {#shipping-&-logistics}

   1. #### **Shipping Orchestration**

The system needs to provide a shipping orchestration function responsible for managing shipments, coordinating with multiple carriers, and standardizing shipping operations. The shipping service shall act as an orchestrator and shall not directly embed carrier‑specific business logic into core workflows.

2. #### **Carrier Adapter Support**

The system needs to support integration with multiple shipping carriers through an adapter mechanism. Each carrier integration shall be encapsulated within an adapter to allow carrier changes or additions without impacting core shipping logic.

3. #### **Shipment Management**

The system needs to manage shipment entities associated with orders. Each shipment shall store information such as order reference, warehouse reference, carrier, service type, shipping fee, tracking number, and shipment status.

4. #### **Shipment Status Standardization**

The system needs to standardize shipment statuses internally. Carrier‑specific shipment statuses shall be mapped to predefined internal shipment statuses to ensure consistent tracking and processing.

5. #### **Shipping Fee Quotation**

The system needs to calculate shipping fees by requesting shipping quotes from supported carriers. Based on provided shipment details, the system shall return available shipping options including carrier, estimated delivery time, and cost.

6. #### **Carrier Selection Handling**

The system needs to support selecting a shipping carrier based on defined rules or configurations. Carrier selection logic may evolve over time without requiring changes to core shipping workflows.

7. #### **Shipment Creation**

The system needs to create shipments after an order has been successfully paid. Upon shipment creation, the system shall coordinate with the selected carrier to obtain tracking information and store shipment details.

8. #### **Shipment Tracking**

The system needs to track shipment progress. Shipment status updates may be obtained by polling carrier systems or by receiving carrier callbacks. Shipment information shall be updated based on mapped internal statuses.

9. #### **Shipment Status Update Handling**

The system needs to process shipment status updates from carriers. Updates shall be validated, mapped to internal statuses, and applied in an idempotent manner.

10. #### **Shipment Event Emission**

The system needs to emit shipment‑related events when shipment status changes occur. These events shall be published for other services to consume.

11. #### **Carrier Failure Handling**

The system needs to handle carrier integration failures gracefully. When carrier services are unavailable or return errors, the system shall apply retry and fallback mechanisms without blocking order processing.

12. #### **Retry & Circuit Breaker Support**

The system needs to apply retry policies and circuit breaker mechanisms when interacting with carriers. These mechanisms shall be applied per carrier to isolate failures and protect system stability.

13. #### **Multi‑Carrier Strategy**

The system needs to support shipping operations across multiple carriers. Carrier selection may be based on factors such as cost, delivery time, or reliability. Carrier strategy rules may evolve over time.

14. #### **Carrier Performance Tracking**

The system needs to track carrier performance metrics such as delivery success rate and delivery time. Tracked data may be used for operational monitoring and carrier evaluation.

15. #### **Idempotent Shipping Operations**

The system needs to ensure idempotent processing for critical shipping operations, including shipment creation and shipment status updates.

16. #### **Asynchronous Processing**

The system needs to process shipping operations asynchronously. Interactions with carrier systems shall not block core business flows.

4. # **Other Requirements** {#other-requirements}

   1. ## **General implementation principles** {#general-implementation-principles}

Each service in the system must have a clearly defined responsibility and business boundary (bounded context).  
Every service must have an explicit owner, either a team or an individual, who is responsible for its design, operation, and quality.

Services are **not allowed** to:

* Access databases owned by other services

* Share database schemas or tables with other services

Each service must fully own its data and expose access only through APIs or events. This rule is mandatory to ensure loose coupling, maintainability, and independent evolution of services.

2. ## **API & Contract Management** {#api-&-contract-management}

Every service must expose clear and well‑defined APIs.  
All APIs must:

* Be versioned (for example: /api/v1, /api/v2)

* Remain backward compatible whenever possible

Each service must provide an OpenAPI (Swagger) specification that documents:

* Available endpoints

* Request and response formats

* Error responses

Any contract between services (API or event schema) must be reviewed and approved before changes are introduced to prevent breaking dependent services.

3. ## **Configuration & Secrets Management** {#configuration-&-secrets-management}

Sensitive information must never be hardcoded in source code. This includes:

* API keys

* Database credentials

* Access tokens

Configuration and secrets must be managed using:

* Environment variables for non‑sensitive configuration

* A secure secret management system such as Vault or a cloud‑managed secrets service

This approach ensures security, flexibility, and safe deployment across environments.

5. # **Non-functional Requirements** {#non-functional-requirements}

   1. ## **Performance & Scalability** {#performance-&-scalability}

The system shall meet the following response time requirements under normal operating conditions:

| Function | SLA |
| :---- | :---- |
| User login / authentication | ≤ 500 ms |
| Product search | ≤ 800 ms |
| Add to cart | ≤ 500 ms |
| Order creation | ≤ 1.5 seconds |
| Auction bid placement | ≤ 300 ms |
| Notification delivery | ≤ 1 second (asynchronous) |

Auction bidding is considered a critical path and shall be optimized for low latency.

The system shall support the following minimum throughput targets:

| Service | Target |
| :---- | :---- |
| Catalog Service | ≥ 1,000 requests/second |
| Commerce Service | ≥ 500 requests/second |
| Auction Service (bidding) | ≥ 3,000 bids/minute |
| Notification Service | ≥ 10,000 messages/minute |

All system services shall support horizontal scaling. Services shall be designed as stateless APIs and shall not rely on in‑memory state, except for temporary caching or bidding optimization mechanisms.

The Auction Service shall handle high‑concurrency bidding scenarios on a single auction. The system shall use appropriate concurrency control mechanisms such as in‑memory caching and optimistic locking to prevent data inconsistency.

2. ## **Availability & Reliability** {#availability-&-reliability}

The system shall meet the following availability targets:

| Component | SLA |
| :---- | :---- |
| Core Platform | 99.9% |
| Auction Service | 99.5% |
| Payment Integration | As defined by the payment provider |

Failures in non‑critical services, such as the Notification Service, shall not cause order processing to fail.  
Payment gateway timeouts shall be retried up to three times and support manual reconciliation if required.  
The Auction Service shall ensure that no valid bid data is lost during service restarts.

3. ## **Data Consistency & Integrity** {#data-consistency-&-integrity}

The system shall enforce strong consistency for critical business data, including orders, payments, and auction results.  
Eventual consistency may be applied to non‑critical components such as notifications, search indexing, and reporting.

All critical APIs, including order creation, bid placement, and payment callbacks, shall be idempotent to prevent duplicate processing.

4. ## **Security & Compliance** {#security-&-compliance}

The system shall use OAuth 2.0 and JWT‑based authentication. Tokens shall have defined expiration times and support refresh tokens.  
Role‑based access control (RBAC) shall be enforced for customers and administrators.

All system traffic shall be encrypted using HTTPS/TLS. Mutual TLS may be applied for service‑to‑service communication.  
Sensitive data such as passwords and payment references shall be encrypted at rest.  
The system shall not store card numbers or CVV data.

The Payment Service shall not store sensitive card information and shall comply with minimum PCI‑DSS requirements.  
Payment logs shall store only masked or non‑sensitive data.

5. ## **Observability & Monitoring** {#observability-&-monitoring}

The system shall use centralized logging with a standardized log format, including timestamp, trace identifier, and masked user identifiers.  
Log levels shall include INFO, WARN, and ERROR.

The system shall collect metrics for request rate, error rate, and latency (p95 and p99).  
Alerts shall be triggered when error rates exceed 1% or when latency breaches defined SLA thresholds.

Distributed tracing shall be supported across the system, covering API Gateway, internal services, and external integrations.  
Tracing is mandatory for critical flows such as checkout and auction settlement.

6. ## **Maintainability & Extensibility** {#maintainability-&-extensibility}

The system shall follow clean architecture principles and domain‑driven design. Unit test coverage shall be at least 70%.

APIs shall follow RESTful design principles and support versioning (e.g., /api/v1). Backward compatibility shall be maintained across versions.

System configuration shall be externalized from code and support separate configurations for development, staging, and production environments.

7. ## **Deployment & Operations** {#deployment-&-operations}

The system shall support automated CI/CD pipelines, including build, test, and deployment stages. Deployments shall support zero‑downtime strategies such as rolling or blue‑green deployments.

The system shall be containerized using Docker and support orchestration platforms such as Kubernetes or equivalent.

Databases shall be backed up daily. The system shall support a recovery time objective (RTO) of no more than 4 hours and a recovery point objective (RPO) of no more than 15 minutes.

8. ## **Data Retention & Auditing** {#data-retention-&-auditing}

The system shall retain data according to the following minimum requirements:

| Data Type | Retention Period |
| :---- | :---- |
| Orders | ≥ 5 years |
| Auction history | ≥ 3 years |
| System logs | ≥ 90 days |

Audit logs shall be generated for critical activities including login, order processing, payment, and auction results. Audit logs shall be immutable and not editable.

[image1]: <data:image/png;base64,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>

[image2]: <data:image/png;base64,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>

[image3]: <data:image/png;base64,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>