# Installs (or re-installs) the Greenline HR database objects into FREEPDB1.
#
#   .\install.ps1                      uses Windows authentication:  / as sysdba
#   .\install.ps1 "sys@//host:1521/FREE as sysdba"   asks for the SYS password
#
# Everything is rebuilt around today's date, so run it again on the day of a demo.
param([string]$Connect = "/ as sysdba")

Push-Location $PSScriptRoot
try {
    sqlplus -L -S $Connect "@install.sql"
}
finally {
    Pop-Location
}
