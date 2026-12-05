ELF ?= RunPayload.elf
OUT_DIR ?= ..

ifdef HOST_TEST
CC ?= cc
CFLAGS += -DRG_HOST_TEST
else
PS5_PAYLOAD_SDK ?= /opt/ps5-payload-sdk
include $(PS5_PAYLOAD_SDK)/toolchain/prospero.mk
endif

CFLAGS += -O2 -Wall -Wextra -std=gnu11
all: $(ELF)
main.o: main.c
	$(CC) $(CFLAGS) -c $< -o $@
payloads.o: payloads.S
	$(CC) -c $< -o $@
$(ELF): main.o payloads.o
	$(CC) $^ -o $@
clean:
	rm -f $(ELF) main.o payloads.o
.PHONY: all clean
