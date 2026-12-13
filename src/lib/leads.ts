export const STATUSES = [
  "Cold",
  "Open",
  "New",
  "Active",
  "Registered",
  "Qualified",
  "Proposal",
  "Needs Analysis",
  "Site Visit",
  "Follow-up",
  "Allocation",
  "DNP",
  "NATC",
  "Incomplete",
  "Lost",
] as const;

export type Status = (typeof STATUSES)[number];

export const OWNER = "Sabarinadh";
export const TERRITORY = "South Bangalore";

export const TASK_TYPES = ["Contacted", "Follow-up", "Site Visit"] as const;
export type TaskType = (typeof TASK_TYPES)[number];

export type LeadTask = {
  id: string;
  type: TaskType;
  due: string;
  done: boolean;
};

export type Lead = {
  id: string;
  name: string;
  phone: string;
  project: string;
  requirement: string;
  status: Status;
  notes: string;
  followUp: string;
  updatedAt: string;
  owner: string;
  territory: string;
  vertical: string;
  tasks: LeadTask[];
};

export type LeadInput = {
  name: string;
  phone: string;
  project: string;
  vertical: string;
  requirement: string;
  status: Status;
  notes: string;
  followUp: string;
};

const CLOSED = new Set<Status>(["Lost", "DNP", "NATC", "Incomplete"]);

export function isClosed(status: Status) {
  return CLOSED.has(status);
}

export function digits(value: string) {
  return value.replace(/\D/g, "");
}

export function formatPhone(raw: string): string | null {
  let d = digits(raw);
  if (d.startsWith("91") && d.length > 10) d = d.slice(2);
  if (d.startsWith("0")) d = d.slice(1);
  if (d.length !== 10) return null;
  return `+91 ${d}`;
}

export function phoneId(phone: string) {
  return digits(phone).slice(-10);
}

export function telHref(phone: string) {
  return `tel:+91${phoneId(phone)}`;
}

export function waHref(lead: Pick<Lead, "name" | "phone" | "project">) {
  const project = lead.project ? ` regarding ${lead.project}` : "";
  const text = `Hello ${lead.name}, this is a follow-up${project}.`;
  return `https://wa.me/91${phoneId(lead.phone)}?text=${encodeURIComponent(text)}`;
}

export function todayStamp() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function nextDayStamp() {
  const base = new Date(`${todayStamp()}T12:00:00+05:30`);
  base.setDate(base.getDate() + 1);
  return base.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export function normalizeLead(raw: Partial<Lead> & Pick<Lead, "id" | "name" | "phone">): Lead {
  const status = raw.status && STATUSES.includes(raw.status) ? raw.status : "Open";
  const tasks = Array.isArray(raw.tasks)
    ? raw.tasks.filter(
        (task): task is LeadTask =>
          !!task &&
          typeof task.id === "string" &&
          TASK_TYPES.includes(task.type) &&
          typeof task.done === "boolean",
      )
    : [];
  return {
    id: raw.id,
    name: raw.name,
    phone: raw.phone,
    project: raw.project ?? "",
    vertical: raw.vertical?.trim() || "Desk",
    requirement: raw.requirement ?? "",
    status,
    notes: raw.notes ?? "",
    followUp: raw.followUp ?? "",
    updatedAt: raw.updatedAt ?? IMPORTED_AT,
    owner: raw.owner?.trim() || OWNER,
    territory: raw.territory?.trim() || TERRITORY,
    tasks,
  };
}

type Row = [string, string, string, Status, string, string];

const RAW: Row[] = [
  ["Deeksha", "8277081961", "Sobha Neopolis, Sobha Ayana", "Registered", "", ""],
  ["Aniket Kumar", "8971610947", "Sobha Neopolis", "Registered", "", ""],
  ["Jaysudha", "9790756272", "Sobha Neopolis, Sobha Ayana", "Registered", "", ""],
  ["Lakshay Jain", "8397986715", "Sobha Neopolis", "Registered", "4 BHK", ""],
  ["Vanitha", "8861122414", "Sobha Neopolis", "Registered", "3.5 BHK", ""],
  ["Nagesh", "9448620685", "Sobha Neopolis, Sobha Ayana", "Registered", "", ""],
  ["manjusha", "7090058700", "Sobha Infinia", "Registered", "", ""],
  ["apurba", "8939346477", "Sobha Neopolis", "Registered", "", ""],
  ["Chayan Singha", "8700255812", "Sobha Infinia", "Registered", "3.5 BHK, 4 BHK", ""],
  ["prateek", "7982041171", "Sobha Infinia", "Registered", "", ""],
  ["Deepti", "9355253545", "Sobha Infinia", "Registered", "", ""],
  ["Aniket Jain", "9870447911", "Sobha Infinia", "Registered", "4 BHK", ""],
  ["Neelam Sharma", "9019362273", "Sobha Infinia", "Registered", "", ""],
  ["Mike", "8951984306", "Sobha Infinia", "Registered", "4 BHK", "Shown while searching seema"],
  ["Anish patil", "9962877217", "Sobha Infinia", "Registered", "3.5 BHK, 4 BHK", ""],
  ["apoorva", "9886655913", "Sobha Infinia", "Registered", "", ""],
  ["apoorva", "9886133533", "Sobha Infinia", "Registered", "", ""],
  ["Ashok", "9920740177", "Sobha Magnus", "Qualified", "3 BHK, 4 BHK", "Alt 9920740117"],
  ["Seema Belagur", "8970011881", "Sobha Valley View, Sobha Ayana", "Qualified", "3 BHK", ""],
  ["Shree Harsha", "7073224881", "Sobha Infinia", "Qualified", "4 BHK", ""],
  ["sagrika", "9503703821", "Sobha Infinia", "Proposal", "", "Created 04-09-2026. Expiry 2026-12-03. Last call not available."],
  ["Vidya", "9380168669", "Sobha Infinia", "Proposal", "", "Visit planned 14 Sep, Ganesh Chaturthi. Expiry 2026-11-28."],
  ["Jayashree", "9663760838", "Sobha Infinia", "Proposal", "", "23/9 under discussion. Expiry 2026-12-22."],
  ["Vipasa Sonthalla", "9903300694", "Sobha Infinia", "Needs Analysis", "4 BHK at 3 cr", "18/9 looking for 4BHK at 3cr. Expiry 2026-10-17."],
  ["Mridul Talukdar", "8179649848", "Sobha Infinia", "Needs Analysis", "", "2/10 have to follow up. Expiry 2026-12-29."],
  ["Tiju Thomas", "8123667195", "Sobha Valley View", "Needs Analysis", "", "Valley view customer visit"],
  ["pranav", "9880978165", "Sobha Infinia", "Proposal", "", "Shall plan and confirm"],
  ["Jibendu", "8987308038", "Sobha Neopolis, Sobha Infinia", "Active", "1–4 BHK", "Registration timer was running"],
  ["Maneet", "9739004524", "Sobha Infinia", "Active", "", "Registration timer was running"],
  ["Rohit", "9830064585", "Sobha Infinia", "Active", "3 BHK", "Registration timer was running"],
  ["Savitha", "8317361439", "Sobha Valley View", "Site Visit", "", "STM Varsha Srivastava. Attended by Avin. Alt 9591100916"],
  ["Ms. Hansha H", "9740800884", "Sobha Valley View", "Site Visit", "", "STM Munesh Verma. Attended by Avin"],
  ["Shiva Kumar", "9902832843", "Sobha Valley View", "Site Visit", "", "Site visit completed 22/08/2026. STM Souganth attended"],
  ["Sreeni", "9983003335", "Sobha Infinia", "Follow-up", "", "Registration request 2 Oct 2026. EMP Akhil Parameswar 012661. From Vishnu Nair"],
  ["monika", "9448396803", "", "Allocation", "", "CP Shiva Bihani. Owner Anchal Agrahari. Allocation done"],
  ["chitra", "9019907368", "", "New", "", "CP Gagan Raj K"],
  ["Nagesh Bhatt DK", "9481651528", "", "New", "", "CP Daksha K M"],
  ["Pooja (Avik)", "8660176315", "", "New", "", "CP Madhushree. Owner Sagar G"],
  ["Arjun", "9632319835", "", "New", "", "Source digital. Owner Kannam Raja Shekar"],
  ["Sharath", "9845722000", "", "New", "", "CP Proptimes Consultancy Services. Owner Bharath Singh"],
  ["Savitha H", "9739138186", "", "New", "", "Source digital. Owner Munesh R Verma. hanumansavitha@gmail.com"],
  ["Gururaj", "9790714719", "", "New", "", "CP Investoxpert Advisors. Owner Ashley John Eldon"],
  ["Sreenivasan / Roshni C", "9828575550", "", "New", "", "roshni.sreeni01@gmail.com. Mobile ends 3335"],
  ["Subhashish", "9916957674", "Sobha Magnus", "Incomplete", "", "Validation error on account"],
  ["Raj", "8660373673", "", "Incomplete", "", "Validation error on account"],
  ["Ravindra", "8839456566", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Savitha", "9901213095", "Sobha Valley View", "DNP", "", "Ring not going through"],
  ["Vijaya", "8660388082", "Sobha Valley View", "DNP", "", "Picking up but not speaking"],
  ["Sidhu", "9986028926", "Sobha Valley View", "Lost", "", "No requirement"],
  ["L Krishna Rao", "9442357057", "Sobha Valley View", "Lost", "", "No requirement / no property"],
  ["Swaranlatha", "8754182141", "Sobha Valley View", "DNP", "", ""],
  ["Ganesh", "7259507666", "Sobha Valley View", "Lost", "", "No property. Not interested in interiors"],
  ["Sandhya", "9986004531", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Sahana", "9741172962", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Deepak", "7760038886", "Sobha Valley View", "DNP", "", ""],
  ["Sidarshan", "9972333244", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Sharath", "9901506569", "Sobha Valley View", "Lost", "", "Not looking for interiors"],
  ["Darshith Bhat", "9901781414", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Mohan", "9880057216", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Santosh Bhat", "8884100238", "Sobha Valley View", "Lost", "", "Disconnected saying no"],
  ["Sunitha", "9902887921", "Sobha Valley View", "DNP", "", ""],
  ["K M Soumya", "7259155773", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Rahul kumar", "9036293801", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Divya", "7204742974", "Sobha Valley View", "DNP", "", "Disconnected twice"],
  ["Atim", "9404300323", "Sobha Valley View", "Lost", "", "Had a site visit. No interiors requirement"],
  ["Stephen", "9353378999", "Sobha Valley View", "NATC", "", "Wrong number"],
  ["Sathya", "9952903605", "Sobha Valley View", "Lost", "", "Sold the property. No interiors requirement. Earlier STM Dinesh R visited"],
  ["Nagaraj", "9008366175", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Aditya", "8867862250", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Abhishek", "9538160054", "Sobha Valley View", "DNP", "", ""],
  ["Vivek", "8962000211", "Sobha Valley View", "DNP", "", ""],
  ["Dolly", "7004220443", "Sobha Valley View", "Lost", "", "Does not want interiors"],
  ["Abhishek", "9986075949", "Sobha Valley View", "Lost", "", "Says no property in Sobha Valley View"],
  ["Sunil Venkatesh", "9243166846", "", "New", "", "Master contact list"],
  ["Priyanka", "9182079168", "", "New", "", "Master contact list"],
  ["Krishna Rao", "8217388405", "", "New", "", "Master contact list"],
  ["Shinjini Das", "9985166635", "", "New", "", "Master contact list"],
  ["Anand Verma", "8197998597", "", "New", "", "Master contact list"],
  ["Kushagra", "9319666593", "", "New", "", "Master contact list"],
  ["Neeta", "9447221627", "", "New", "", "Master contact list"],
  ["Sharad", "9446371627", "", "New", "", "Master contact list"],
  ["Priya", "8904941148", "", "New", "", "Master contact list"],
  ["Lakshya", "6366313626", "", "New", "", "Master contact list"],
  ["Kiran", "9535820820", "", "New", "", "Master contact list"],
  ["Priya Sharma", "8904041148", "", "New", "", "Master contact list"],
  ["Grace", "9986736776", "", "New", "", "Master contact list"],
  ["Arvind Patil", "9448454547", "", "New", "", "Master contact list"],
  ["Richa Pandey", "8431781321", "", "New", "", "Master contact list"],
  ["Arup Maity", "9008754122", "", "New", "", "Master contact list"],
  ["Sharma", "7304125663", "", "New", "", "Master contact list"],
  ["Mukhtar KRS", "8050515848", "", "New", "", "Master contact list"],
  ["Srikanth", "9742367151", "", "New", "", "Master contact list"],
  ["Satinder Thapar", "9810066248", "", "New", "", "Master contact list"],
  ["Mohan Rao", "9148419921", "", "New", "", "Master contact list"],
  ["Avanesh Vargeese", "9108724008", "", "New", "", "Master contact list"],
  ["Ayan Dalal", "9475337952", "", "New", "", "Master contact list"],
  ["Vishwanath Patil", "7619239799", "", "New", "", "Master contact list"],
  ["Pankaj Jain", "9810733974", "", "New", "", "Master contact list"],
  ["Praveen Kumar", "9886000939", "", "New", "", "Master contact list"],
  ["Vasavi Reddy", "8985762482", "", "New", "", "Master contact list"],
  ["Mahesh P", "9964586382", "", "New", "", "Master contact list"],
  ["Prashanth KV", "7892524690", "", "New", "", "Master contact list"],
  ["Ramith Shetty", "9845065563", "", "New", "", "Master contact list"],
  ["Bharat Dighe", "9821033321", "", "New", "", "Master contact list"],
  ["Nimeesh Patel", "9886570590", "", "New", "", "Master contact list"],
  ["Shushant Sher", "8095327688", "", "New", "", "Master contact list"],
  ["Rakesh", "9880944014", "", "New", "", "Master contact list"],
  ["Kedar Reddy", "9481341333", "", "New", "", "Master contact list"],
  ["Punam", "8123283401", "", "New", "", "Master contact list"],
  ["Kajal", "8908825806", "", "New", "", "Master contact list"],
  ["Ab cd", "7799116169", "", "New", "", "Master contact list"],
  ["Mahantesh", "8548008008", "", "New", "", "Master contact list"],
  ["Premlata Aggarwal", "8884381390", "", "New", "", "Master contact list"],
  ["Anindeya Sen", "9632111300", "", "New", "", "Master contact list"],
  ["Sneha Soni", "7259953606", "", "New", "", "Master contact list"],
  ["Chandu", "9742722917", "", "New", "", "Master contact list"],
  ["Adarsh Agarwal", "8867176761", "", "New", "", "Master contact list"],
  ["Sriniket Srivastava", "7676926375", "", "New", "", "Master contact list"],
  ["SS", "7760100400", "", "New", "", "Master contact list"],
  ["Rajan Kumar", "8792247458", "", "New", "", "Master contact list"],
  ["Shailesh Kumar", "7259142000", "", "New", "", "Master contact list"],
  ["Madhu", "9964958580", "", "New", "", "Master contact list"],
  ["Sekhar Dora", "8018034374", "", "New", "", "Master contact list"],
  ["Nitish Kumar", "9975916776", "", "New", "", "Master contact list"],
  ["Abhay Aradhya", "9741009845", "", "New", "", "Master contact list"],
  ["Prakhar", "7506081198", "", "New", "", "Master contact list"],
  ["Chinmayee Routray", "7022384017", "", "New", "", "Master contact list"],
  ["Salman Mohd", "9639864557", "", "New", "", "Master contact list"],
  ["A A", "9819760210", "", "New", "", "Master contact list"],
  ["Mr Jadhav", "7907444911", "", "New", "", "Master contact list"],
  ["Sachin Jain", "9663914005", "", "New", "", "Master contact list"],
  ["Amol Rebello", "7706933988", "", "New", "", "Master contact list"],
  ["Ribelo", "9598473459", "", "New", "", "Master contact list"],
  ["Pawan Kumar", "6309077625", "", "New", "", "Master contact list"],
  ["Adhitya Group", "9945234273", "", "New", "", "Master contact list"],
  ["Kalpana", "9845030872", "", "New", "", "Master contact list"],
  ["Dinesh Nanjappa", "9845239233", "Sobha Valley View", "Site Visit", "", "STM KJR Prasad. Customer at site. Attended by KJR Prasad"],
  ["Karthik", "9591919798", "Sobha Valley View", "Site Visit", "", "STM Bastin Selvakumar"],
  ["Somashekar", "9916813256", "Sobha Valley View", "Site Visit", "", "STM Drona Rawat. Assisted by Avin"],
  ["Sunanda Mannur", "9449055591", "Sobha Valley View", "Site Visit", "", "STM Tushar Bhasker. Customer at site. Assisted by Avin"],
  ["Mukundan", "9738478320", "Sobha Valley View", "Site Visit", "", "STM Harsha Kumar V. Visited. Attended by Santhosh. 15 Feb"],
  ["Prajna Jagadeesh", "9916094590", "Sobha Valley View", "Site Visit", "", "STM Syed Taufiq M. At site. Attended by Santhosh. 15 Feb"],
  ["P Suresh", "7259187980", "Sobha Valley View", "Site Visit", "", "STM Manjunath Kurba. At site. Attended by Chethan. 21 Feb"],
  ["Kamala Raghunath", "7322974249", "Sobha Valley View", "Site Visit", "", "STM Abhishek Roy. At site. Attended by Parshwanath Jain N D. 22 Feb"],
  ["Bhushan", "7972998730", "Sobha Valley View", "Site Visit", "", "STM Pranav C. At site. Attended by Santosh. 4 Mar"],
];

const IMPORTED_AT = "2026-12-11T00:00:00.000Z";

export function seedLeads(): Lead[] {
  const seen = new Set<string>();
  const leads: Lead[] = [];
  for (const [name, phone] of RAW) {
    const formatted = formatPhone(phone);
    if (!formatted) continue;
    const id = phoneId(formatted);
    if (seen.has(id)) continue;
    seen.add(id);
    leads.push({
      id,
      name,
      phone: formatted,
      project: "",
      vertical: "Desk",
      requirement: "",
      status: "Cold",
      notes: "",
      followUp: "",
      updatedAt: IMPORTED_AT,
      owner: OWNER,
      territory: TERRITORY,
      tasks: [],
    });
  }
  return leads;
}

export function toCsv(leads: Lead[]) {
  const header = ["Name", "Number", "Owner", "Territory", "Project", "Requirement", "Status", "Tasks", "Follow up", "Notes"];
  const lines = [header.join(",")];
  for (const lead of leads) {
    const tasks = (lead.tasks ?? [])
      .map((task) => `${task.done ? "Done" : "Open"} ${task.type}${task.due ? ` ${task.due}` : ""}`)
      .join("; ");
    const cells = [
      lead.name,
      lead.phone,
      lead.owner,
      lead.territory,
      lead.project,
      lead.requirement,
      lead.status,
      tasks,
      lead.followUp,
      lead.notes,
    ].map((cell) => `"${cell.replaceAll('"', '""')}"`);
    lines.push(cells.join(","));
  }
  return lines.join("\n");
}
