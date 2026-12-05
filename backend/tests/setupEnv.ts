// Force isolated test environment BEFORE any application module loads DB or config
process.env.NODE_ENV = "test";
