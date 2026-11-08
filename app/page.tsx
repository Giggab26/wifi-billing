"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { supabase } from "../lib/supabase";

type Package = {
  id: number;
  name: string;
  price: number;
  duration_hours: number;
};

type Customer = {
  id: number;
  name: string;
  phone: string;
  package_id: number | null;
  status: "Active" | "Inactive";
  plan: string;
  amount: number;
};

type Voucher = {
  id: number;
  code: string;
  package_id: number | null;
  plan: string;
  price: number;
  durationHours: number;
  status: "Unused" | "Redeemed" | "Expired";
  createdAt: string;
};

type Payment = {
  id: number;
  package_id: number | null;
  phone_number: string;
  amount: number;
  status: string;
  mpesa_receipt_number: string | null;
  result_description: string | null;
  created_at: string;
  packageName: string;
};

const navigation = [
  "Dashboard",
  "Customers",
  "Packages",
  "Vouchers",
  "Payments",
];

const voucherCharacters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export default function Home() {
  const [section, setSection] = useState("Dashboard");
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);

  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [planId, setPlanId] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [voucherPlanId, setVoucherPlanId] = useState("");
  const [voucherCount, setVoucherCount] = useState("5");

  const [paymentPhone, setPaymentPhone] = useState("");
  const [paymentPackageId, setPaymentPackageId] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setNotice("");

    const [
      { data: packageRows, error: packageError },
      { data: customerRows, error: customerError },
      { data: voucherRows, error: voucherError },
    ] = await Promise.all([
      supabase
        .from("packages")
        .select("id, name, price, duration_hours")
        .order("price"),

      supabase
        .from("customers")
        .select("id, name, phone, package_id, status, created_at")
        .order("created_at", { ascending: false }),

      supabase
        .from("vouchers")
        .select("id, code, package_id, status, created_at")
        .order("created_at", { ascending: false }),
    ]);

    if (packageError || customerError || voucherError) {
      console.error({
        packageError,
        customerError,
        voucherError,
      });

      setNotice(
        "Could not load data. Check your Supabase connection, login, and database policies."
      );

      setLoading(false);
      return;
    }

    const packageList = (packageRows ?? []) as Package[];
    const customerList = customerRows ?? [];
    const voucherList = voucherRows ?? [];

    setPackages(packageList);

    setCustomers(
      customerList.map((row) => {
        const pkg = packageList.find(
          (item) => item.id === row.package_id
        );

        return {
          id: row.id,
          name: row.name,
          phone: row.phone,
          package_id: row.package_id,
          status: row.status === "Inactive" ? "Inactive" : "Active",
          plan: pkg?.name ?? "Not assigned",
          amount: Number(pkg?.price ?? 0),
        };
      })
    );

    setVouchers(
      voucherList.map((row) => {
        const pkg = packageList.find(
          (item) => item.id === row.package_id
        );

        return {
          id: row.id,
          code: row.code,
          package_id: row.package_id,
          plan: pkg?.name ?? "Package unavailable",
          price: Number(pkg?.price ?? 0),
          durationHours: Number(pkg?.duration_hours ?? 0),
          status: row.status as Voucher["status"],
          createdAt: row.created_at,
        };
      })
    );

    if (packageList.length > 0) {
      setPlanId((current) =>
        current || String(packageList[0].id)
      );

      setVoucherPlanId((current) =>
        current || String(packageList[0].id)
      );

      setPaymentPackageId((current) =>
        current || String(packageList[0].id)
      );
    }

    setLoading(false);

    // Load payment history separately.
    setPaymentsLoading(true);

    try {
      const { data: paymentRows, error: paymentError } =
        await supabase
          .from("payments")
          .select(
            "id, package_id, phone_number, amount, status, mpesa_receipt_number, result_description, created_at"
          )
          .order("created_at", { ascending: false });

      if (paymentError) {
        console.error("Payment history error:", paymentError);
        setPayments([]);
        setNotice(
          "Customers, packages and vouchers loaded, but payment history could not load. Check payments table permissions."
        );
      } else {
        setPayments(
          (paymentRows ?? []).map((row) => {
            const pkg = packageList.find(
              (item) => item.id === row.package_id
            );

            return {
              ...row,
              amount: Number(row.amount),
              packageName: pkg?.name ?? "Package unavailable",
            };
          })
        );
      }
    } finally {
      setPaymentsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function addCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setNotice("");

    if (!name.trim() || !phone.trim()) {
      setNotice("Enter the customer's name and phone number.");
      return;
    }

    if (!planId) {
      setNotice("Create a package before adding a customer.");
      return;
    }

    setBusy(true);

    const { error } = await supabase.from("customers").insert({
      name: name.trim(),
      phone: phone.trim(),
      package_id: Number(planId),
      status: "Active",
    });

    setBusy(false);

    if (error) {
      console.error(error);

      setNotice(
        error.code === "23505"
          ? "That phone number already exists."
          : `Could not add customer: ${error.message}`
      );

      return;
    }

    setName("");
    setPhone("");
    setShowForm(false);
    setNotice("Customer saved to Supabase successfully.");

    await loadData();
  }

  async function changeStatus(customer: Customer) {
    setNotice("");

    const newStatus =
      customer.status === "Active" ? "Inactive" : "Active";

    const { error } = await supabase
      .from("customers")
      .update({ status: newStatus })
      .eq("id", customer.id);

    if (error) {
      console.error(error);
      setNotice(`Could not update customer: ${error.message}`);
      return;
    }

    setCustomers((previous) =>
      previous.map((item) =>
        item.id === customer.id
          ? { ...item, status: newStatus }
          : item
      )
    );

    setNotice(`Customer marked ${newStatus.toLowerCase()}.`);
  }
    async function generateVouchers() {
    const count = Number(voucherCount);

    const pkg = packages.find(
      (item) => item.id === Number(voucherPlanId)
    );

    if (!Number.isInteger(count) || count < 1 || count > 50) {
      setNotice("Choose between 1 and 50 vouchers.");
      return;
    }

    if (!pkg) {
      setNotice("Please select a valid package.");
      return;
    }

    setBusy(true);
    setNotice("");

    const existingCodes = new Set(
      vouchers.map((voucher) => voucher.code)
    );

    const newRows: {
      code: string;
      package_id: number;
      status: "Unused";
    }[] = [];

    while (newRows.length < count) {
      let code = "";

      for (let i = 0; i < 8; i++) {
        code += voucherCharacters[
          Math.floor(Math.random() * voucherCharacters.length)
        ];
      }

      if (existingCodes.has(code)) continue;

      existingCodes.add(code);

      newRows.push({
        code,
        package_id: pkg.id,
        status: "Unused",
      });
    }

    const { error } = await supabase
      .from("vouchers")
      .insert(newRows);

    setBusy(false);

    if (error) {
      console.error(error);
      setNotice(`Could not save vouchers: ${error.message}`);
      return;
    }

    setNotice(`${count} voucher(s) saved to Supabase.`);

    await loadData();
  }

  async function redeemVoucher(voucher: Voucher) {
    if (voucher.status !== "Unused") {
      setNotice("This voucher has already been used or expired.");
      return;
    }

    const { error } = await supabase
      .from("vouchers")
      .update({ status: "Redeemed" })
      .eq("id", voucher.id);

    if (error) {
      console.error(error);
      setNotice(`Could not redeem voucher: ${error.message}`);
      return;
    }

    setVouchers((previous) =>
      previous.map((item) =>
        item.id === voucher.id
          ? { ...item, status: "Redeemed" }
          : item
      )
    );

    setNotice("Voucher marked as redeemed.");
  }

  function exportVouchers() {
    if (vouchers.length === 0) {
      setNotice("There are no vouchers to export.");
      return;
    }

    const escapeCsv = (value: string | number) =>
      `"${String(value).replace(/"/g, '""')}"`;

    const rows = [
      [
        "Code",
        "Package",
        "Price KES",
        "Duration Hours",
        "Status",
        "Created At",
      ],
      ...vouchers.map((voucher) => [
        voucher.code,
        voucher.plan,
        voucher.price,
        voucher.durationHours,
        voucher.status,
        voucher.createdAt,
      ]),
    ];

    const csv = rows
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "wifi-vouchers.csv";

    document.body.appendChild(link);
    link.click();
    link.remove();

    URL.revokeObjectURL(url);

    setNotice("Voucher CSV exported.");
  }

  async function initiateMpesaPayment(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();
    setNotice("");

    if (!paymentPhone.trim()) {
      setNotice("Enter your M-Pesa phone number.");
      return;
    }

    if (!paymentPackageId) {
      setNotice("Please select an internet package.");
      return;
    }

    setBusy(true);

    try {
      const response = await fetch("/api/mpesa/stkpush", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phoneNumber: paymentPhone.trim(),
          packageId: Number(paymentPackageId),
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        setNotice(result.error || "Could not start M-Pesa payment.");
        return;
      }

      setPaymentPhone("");

      // Refresh history so the new pending payment can appear.
      await loadData();

      setNotice(
        result.message || "Payment request sent. Check your phone."
      );
    } catch (error) {
      console.error("Payment request error:", error);

      setNotice(
        "Could not connect to the payment server. Try again."
      );
    } finally {
      setBusy(false);
    }
  }

  const filteredCustomers = customers.filter((customer) =>
    `${customer.name} ${customer.phone}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  const activeCustomers = customers.filter(
    (customer) => customer.status === "Active"
  ).length;

  const unusedVouchers = vouchers.filter(
    (voucher) => voucher.status === "Unused"
  ).length;

  const redeemedVouchers = vouchers.filter(
    (voucher) => voucher.status === "Redeemed"
  ).length;

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 md:flex">
      <aside className="w-full border-b border-slate-800 bg-slate-900 p-5 md:min-h-screen md:w-64 md:border-b-0 md:border-r">
        <h1 className="text-2xl font-black text-cyan-400">
          WIFI<span className="text-white">BILL</span>
        </h1>

        <p className="mb-8 mt-1 text-xs text-slate-400">
          INTERNET BILLING SYSTEM
        </p>

        <nav className="flex flex-wrap gap-2 md:flex-col">
          {navigation.map((item) => (
            <button
              key={item}
              onClick={() => {
                setSection(item);
                setNotice("");
              }}
              className={`rounded-xl px-4 py-3 text-left transition ${
                section === item
                  ? "bg-cyan-500 font-bold text-slate-950"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              {item === "Dashboard"
                ? "▦"
                : item === "Customers"
                  ? "♙"
                  : item === "Packages"
                    ? "◈"
                    : item === "Vouchers"
                      ? "▤"
                      : "↗"}{" "}
              {item}
            </button>
          ))}
        </nav>

        <div className="mt-8 rounded-xl border border-cyan-900 bg-cyan-950/40 p-4">
          <p className="text-sm font-bold text-cyan-300">
            System status
          </p>

          <p className="mt-2 text-xs text-slate-300">
            Supabase database connected
          </p>

          <p className="mt-1 text-xs text-slate-400">
            M-Pesa and router integration are not configured.
          </p>
        </div>

        <button
          onClick={() => void loadData()}
          className="mt-4 w-full rounded-xl border border-slate-700 px-4 py-3 text-sm hover:border-cyan-400"
        >
          ↻ Refresh data
        </button>
      </aside>

      <section className="min-w-0 flex-1 p-5 md:p-9">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-sm text-cyan-400">
              INTERNET SERVICE PROVIDER
            </p>

            <h2 className="mt-1 text-3xl font-bold">{section}</h2>

            <p className="mt-2 text-sm text-slate-400">
              Manage your Wi-Fi business in one place.
            </p>
          </div>

          <div className="rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-sm">
            🇰🇪 Kenya · KES
          </div>
        </header>

        {notice && (
          <div
            role="status"
            className="mb-5 rounded-xl border border-cyan-800 bg-cyan-950/50 p-3 text-sm text-cyan-200"
          >
            {notice}
          </div>
        )}

        {loading ? (
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-8 text-slate-300">
            Loading data from Supabase...
          </div>
        ) : (
          <>
            {section === "Dashboard" && (
              <>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    {
                      title: "Total customers",
                      value: customers.length,
                      description: "Registered accounts",
                    },
                    {
                      title: "Active customers",
                      value: activeCustomers,
                      description: "Marked active",
                    },
                    {
                      title: "Total vouchers",
                      value: vouchers.length,
                      description: "Saved in the database",
                    },
                    {
                      title: "Packages",
                      value: packages.length,
                      description: "Available internet plans",
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className="rounded-2xl border border-slate-800 bg-slate-900 p-5"
                    >
                      <p className="text-sm text-slate-400">
                        {card.title}
                      </p>

                      <p className="mt-4 text-2xl font-bold text-cyan-300">
                        {card.value}
                      </p>

                      <p className="mt-2 text-xs text-slate-500">
                        {card.description}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-7 rounded-2xl border border-slate-800 bg-slate-900 p-6">
                  <h3 className="text-lg font-bold">Quick actions</h3>

                  <div className="mt-4 flex flex-wrap gap-3">
                    <button
                      onClick={() => {
                        setSection("Customers");
                        setShowForm(true);
                      }}
                      className="rounded-xl bg-cyan-400 px-5 py-3 font-bold text-slate-950 hover:bg-cyan-300"
                    >
                      + Add customer
                    </button>

                    <button
                      onClick={() => setSection("Packages")}
                      className="rounded-xl border border-slate-700 px-5 py-3 hover:bg-slate-800"
                    >
                      View packages
                    </button>

                    <button
                      onClick={() => setSection("Vouchers")}
                      className="rounded-xl border border-slate-700 px-5 py-3 hover:bg-slate-800"
                    >
                      Manage vouchers
                    </button>
                  </div>
                </div>

                <div className="mt-7 rounded-2xl border border-slate-800 bg-slate-900 p-6">
                  <h3 className="mb-4 text-lg font-bold">
                    Recent customers
                  </h3>

                  <CustomerTable
                    customers={filteredCustomers.slice(0, 5)}
                    onStatusChange={changeStatus}
                  />
                </div>
              </>
            )}
                        {section === "Customers" && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-7">
                <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                  <input
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search name or phone..."
                    className="min-w-0 flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 outline-none focus:border-cyan-400"
                  />

                  <button
                    onClick={() => setShowForm(!showForm)}
                    className="rounded-xl bg-cyan-400 px-4 py-3 font-bold text-slate-950"
                  >
                    {showForm ? "Cancel" : "+ Add customer"}
                  </button>
                </div>

                {showForm && (
                  <form
                    onSubmit={addCustomer}
                    className="mb-6 grid gap-3 rounded-xl border border-slate-700 p-4 md:grid-cols-2"
                  >
                    <input
                      required
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Customer full name"
                      className="rounded-lg border border-slate-700 bg-slate-950 p-3"
                    />

                    <input
                      required
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="Phone number"
                      className="rounded-lg border border-slate-700 bg-slate-950 p-3"
                    />

                    <select
                      required
                      value={planId}
                      onChange={(event) => setPlanId(event.target.value)}
                      className="rounded-lg border border-slate-700 bg-slate-950 p-3"
                    >
                      {packages.map((pkg) => (
                        <option key={pkg.id} value={pkg.id}>
                          {pkg.name} — KES{" "}
                          {Number(pkg.price).toLocaleString()}
                        </option>
                      ))}
                    </select>

                    <button
                      type="submit"
                      disabled={busy || packages.length === 0}
                      className="rounded-lg bg-cyan-400 p-3 font-bold text-slate-950 disabled:opacity-50"
                    >
                      {busy ? "Saving..." : "Save customer"}
                    </button>

                    {packages.length === 0 && (
                      <p className="text-sm text-amber-300">
                        Add a package in Supabase before adding customers.
                      </p>
                    )}
                  </form>
                )}

                <CustomerTable
                  customers={filteredCustomers}
                  onStatusChange={changeStatus}
                />
              </div>
            )}

            {section === "Packages" && (
              <div className="grid gap-5 md:grid-cols-3">
                {packages.map((pkg) => (
                  <div
                    key={pkg.id}
                    className="rounded-2xl border border-slate-800 bg-slate-900 p-6"
                  >
                    <p className="text-sm text-cyan-400">
                      INTERNET PACKAGE
                    </p>

                    <h3 className="mt-3 text-2xl font-bold">
                      {pkg.name}
                    </h3>

                    <p className="mt-2 text-sm text-slate-400">
                      {pkg.duration_hours >= 24
                        ? `${pkg.duration_hours / 24} day(s)`
                        : `${pkg.duration_hours} hours`}
                    </p>

                    <p className="my-6 text-3xl font-black">
                      KES {Number(pkg.price).toLocaleString()}
                    </p>

                    <p className="rounded-lg bg-slate-800 p-3 text-xs text-slate-300">
                      Saved package. Router speed is not configured.
                    </p>
                  </div>
                ))}

                {packages.length === 0 && (
                  <p className="text-slate-400">
                    No packages found. Add packages in Supabase.
                  </p>
                )}
              </div>
            )}

            {section === "Vouchers" && (
              <div className="space-y-6">
                <div>
                  <h3 className="text-2xl font-bold">Wi-Fi vouchers</h3>

                  <p className="mt-2 text-slate-400">
                    Generate, manage, and export voucher records saved in Supabase.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <StatCard
                    title="Total vouchers"
                    value={vouchers.length}
                  />

                  <StatCard
                    title="Unused"
                    value={unusedVouchers}
                    color="text-cyan-400"
                  />

                  <StatCard
                    title="Redeemed"
                    value={redeemedVouchers}
                    color="text-green-400"
                  />
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-7">
                  <h3 className="mb-5 text-lg font-bold">
                    Generate new vouchers
                  </h3>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor="voucher-plan"
                        className="mb-2 block text-sm text-slate-300"
                      >
                        Internet package
                      </label>

                      <select
                        id="voucher-plan"
                        value={voucherPlanId}
                        onChange={(event) =>
                          setVoucherPlanId(event.target.value)
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
                      >
                        {packages.map((pkg) => (
                          <option key={pkg.id} value={pkg.id}>
                            {pkg.name} — KES{" "}
                            {Number(pkg.price).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="voucher-count"
                        className="mb-2 block text-sm text-slate-300"
                      >
                        Number of vouchers
                      </label>

                      <select
                        id="voucher-count"
                        value={voucherCount}
                        onChange={(event) =>
                          setVoucherCount(event.target.value)
                        }
                        className="w-full rounded-lg border border-slate-700 bg-slate-950 p-3"
                      >
                        {[1, 5, 10, 20, 50].map((count) => (
                          <option key={count} value={count}>
                            {count} voucher{count === 1 ? "" : "s"}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-end">
                      <button
                        onClick={() => void generateVouchers()}
                        disabled={busy || packages.length === 0}
                        className="w-full rounded-lg bg-cyan-400 p-3 font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                      >
                        {busy ? "Working..." : "Generate vouchers"}
                      </button>
                    </div>
                  </div>

                  <p className="mt-4 text-sm text-slate-400">
                    Package duration:{" "}
                    {packages.find(
                      (pkg) => pkg.id === Number(voucherPlanId)
                    )?.duration_hours ?? 0}{" "}
                    hours.
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-7">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-lg font-bold">Voucher list</h3>

                    <button
                      onClick={exportVouchers}
                      disabled={vouchers.length === 0}
                      className="rounded-lg border border-cyan-500 px-4 py-2 text-cyan-300 hover:bg-cyan-950 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      Export CSV
                    </button>
                  </div>

                  {vouchers.length === 0 ? (
                    <p className="text-slate-400">
                      No vouchers yet. Generate your first vouchers above.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-700 text-slate-400">
                            <th className="p-3">Code</th>
                            <th className="p-3">Package</th>
                            <th className="p-3">Price</th>
                            <th className="p-3">Duration</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">Action</th>
                          </tr>
                        </thead>

                        <tbody>
                          {vouchers.map((voucher) => (
                            <tr
                              key={voucher.id}
                              className="border-b border-slate-800"
                            >
                              <td className="p-3 font-mono font-bold text-cyan-300">
                                {voucher.code}
                              </td>

                              <td className="p-3">{voucher.plan}</td>

                              <td className="p-3">
                                KES {voucher.price.toLocaleString()}
                              </td>

                              <td className="p-3">
                                {voucher.durationHours} hours
                              </td>

                              <td
                                className={`p-3 ${
                                  voucher.status === "Unused"
                                    ? "text-cyan-400"
                                    : voucher.status === "Redeemed"
                                      ? "text-green-400"
                                      : "text-red-400"
                                }`}
                              >
                                {voucher.status}
                              </td>

                              <td className="p-3">
                                {voucher.status === "Unused" ? (
                                  <button
                                    onClick={() =>
                                      void redeemVoucher(voucher)
                                    }
                                    className="whitespace-nowrap rounded-lg border border-green-500/50 px-3 py-2 text-green-400 hover:bg-green-950"
                                  >
                                    Mark redeemed
                                  </button>
                                ) : (
                                  <span className="text-slate-500">
                                    {voucher.status === "Redeemed"
                                      ? "Used"
                                      : "Expired"}
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <p className="text-xs leading-5 text-slate-500">
                  Voucher records are stored in Supabase. Generating a code
                  does not activate internet access; secure redemption and
                  router integration are separate steps.
                </p>
              </div>
            )}

            {section === "Payments" && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 md:p-8">
                  <p className="text-sm font-bold text-cyan-400">
                    PAYMENT MANAGEMENT
                  </p>

                  <h3 className="mt-3 text-2xl font-bold">
                    M-Pesa payments
                  </h3>

                  <p className="mt-2 text-sm text-slate-400">
                    Request payment for an internet package using Safaricom M-Pesa.
                  </p>

                  <form
                    onSubmit={initiateMpesaPayment}
                    className="mt-6 max-w-xl space-y-5"
                  >
                    <div>
                      <label
                        htmlFor="payment-package"
                        className="mb-2 block text-sm text-slate-300"
                      >
                        Select internet package
                      </label>

                      <select
                        id="payment-package"
                        required
                        value={paymentPackageId}
                        onChange={(event) =>
                          setPaymentPackageId(event.target.value)
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3"
                      >
                        <option value="">Choose a package</option>

                        {packages.map((pkg) => (
                          <option key={pkg.id} value={pkg.id}>
                            {pkg.name} — KES{" "}
                            {Number(pkg.price).toLocaleString()}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="payment-phone"
                        className="mb-2 block text-sm text-slate-300"
                      >
                        M-Pesa phone number
                      </label>

                      <input
                        id="payment-phone"
                        required
                        type="tel"
                        value={paymentPhone}
                        onChange={(event) =>
                          setPaymentPhone(event.target.value)
                        }
                        placeholder="0712345678"
                        autoComplete="tel"
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3"
                      />

                      <p className="mt-2 text-xs text-slate-500">
                        Enter a Kenyan mobile number, e.g. 0712345678.
                      </p>
                    </div>

                    <button
                      type="submit"
                      disabled={busy || packages.length === 0}
                      className="w-full rounded-xl bg-cyan-400 px-5 py-3 font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
                    >
                      {busy ? "Sending request..." : "Pay with M-Pesa"}
                    </button>
                  </form>
                </div>

                <div className="rounded-xl border border-amber-700/50 bg-amber-950/30 p-4">
                  <p className="font-bold text-amber-300">
                    Sandbox testing
                  </p>

                  <p className="mt-2 text-sm text-slate-300">
                    Use your Safaricom Daraja sandbox credentials and a
                    supported sandbox test number. A successful STK request
                    only means the prompt was requested; the callback must
                    confirm the payment.
                  </p>
                </div>

                {/* PAYMENT HISTORY */}
                <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 md:p-7">
                  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-lg font-bold">
                        Payment history
                      </h3>

                      <p className="mt-1 text-sm text-slate-400">
                        Records of M-Pesa payment requests and their status.
                      </p>
                    </div>

                    <button
                      onClick={() => void loadData()}
                      disabled={paymentsLoading}
                      className="rounded-lg border border-cyan-500 px-4 py-2 text-cyan-300 hover:bg-cyan-950 disabled:opacity-50"
                    >
                      {paymentsLoading ? "Refreshing..." : "Refresh history"}
                    </button>
                  </div>

                  {paymentsLoading ? (
                    <p className="py-6 text-center text-slate-400">
                      Loading payment history...
                    </p>
                  ) : payments.length === 0 ? (
                    <p className="py-6 text-center text-slate-400">
                      No payment records found yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-700 text-slate-400">
                            <th className="p-3">Phone</th>
                            <th className="p-3">Package</th>
                            <th className="p-3">Amount</th>
                            <th className="p-3">Status</th>
                            <th className="p-3">M-Pesa receipt</th>
                            <th className="p-3">Date</th>
                          </tr>
                        </thead>

                        <tbody>
                          {payments.map((payment) => (
                            <tr
                              key={payment.id}
                              className="border-b border-slate-800"
                            >
                              <td className="whitespace-nowrap p-3">
                                {payment.phone_number}
                              </td>

                              <td className="p-3">
                                {payment.packageName}
                              </td>

                              <td className="whitespace-nowrap p-3">
                                KES {payment.amount.toLocaleString()}
                              </td>

                              <td className="p-3">
                                <span
                                  className={
                                    payment.status.toLowerCase() === "success"
                                      ? "font-bold text-green-400"
                                      : payment.status.toLowerCase() === "failed"
                                        ? "font-bold text-red-400"
                                        : "font-bold text-amber-400"
                                  }
                                >
                                  {payment.status}
                                </span>
                              </td>

                              <td className="whitespace-nowrap p-3 font-mono text-cyan-300">
                                {payment.mpesa_receipt_number || "—"}
                              </td>

                              <td className="whitespace-nowrap p-3 text-slate-400">
                                {new Date(
                                  payment.created_at
                                ).toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function StatCard({
  title,
  value,
  color = "text-white",
}: {
  title: string;
  value: number;
  color?: string;
}) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900 p-5">
      <p className="text-sm text-slate-400">{title}</p>
      <p className={`mt-2 text-3xl font-bold ${color}`}>{value}</p>
    </div>
  );
}

function CustomerTable({
  customers,
  onStatusChange,
}: {
  customers: Customer[];
  onStatusChange: (customer: Customer) => void;
}) {
  if (customers.length === 0) {
    return (
      <p className="py-6 text-center text-slate-400">
        No customers found.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="border-b border-slate-700 text-slate-400">
            <th className="p-3">Customer</th>
            <th className="p-3">Phone</th>
            <th className="p-3">Package</th>
            <th className="p-3">Amount</th>
            <th className="p-3">Status</th>
            <th className="p-3">Action</th>
          </tr>
        </thead>

        <tbody>
          {customers.map((customer) => (
            <tr
              key={customer.id}
              className="border-b border-slate-800"
            >
              <td className="p-3 font-medium">{customer.name}</td>

              <td className="whitespace-nowrap p-3">
                {customer.phone}
              </td>

              <td className="p-3">{customer.plan}</td>

              <td className="whitespace-nowrap p-3">
                KES {customer.amount.toLocaleString()}
              </td>

              <td className="p-3">
                <span
                  className={
                    customer.status === "Active"
                      ? "text-green-400"
                      : "text-red-400"
                  }
                >
                  {customer.status}
                </span>
              </td>

              <td className="p-3">
                <button
                  onClick={() => onStatusChange(customer)}
                  className="whitespace-nowrap rounded-lg border border-slate-700 px-3 py-2 hover:border-cyan-400"
                >
                  {customer.status === "Active"
                    ? "Deactivate"
                    : "Activate"}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}