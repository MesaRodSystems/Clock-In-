document.getElementById("clockInForm").addEventListener("submit", async function(event) {
    event.preventDefault(); // Prevent form submission

    const nameInput = document.getElementById("employeeName").value;
    const messageElement = document.getElementById("message");

    if (!nameInput.trim()) {
        messageElement.textContent = "Please enter your name.";
        return;
    }

    const clockInData = {
        name: nameInput,
        timestamp: new Date().toISOString()
    };

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async function(position) {
            clockInData.location = {
                latitude: position.coords.latitude,
                longitude: position.coords.longitude
            };

            await sendClockInData(clockInData);
            messageElement.textContent = "Clock-in successful!";
        }, function() {
            messageElement.textContent = "Unable to retrieve location.";
        });
    } else {
        messageElement.textContent = "Geolocation is not supported by this browser.";
    }
});

async function sendClockInData(data) {
    try {
        const response = await fetch("/clock-in", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            throw new Error("Failed to send clock-in data.");
        }
    } catch (error) {
        console.error(error);
        document.getElementById("message").textContent = "An error occurred while clocking in.";
    }
}

// Handle Excel file download
document.getElementById('downloadExcel').addEventListener('click', async () => {
    const password = document.getElementById('downloadPassword').value;
    const downloadMessageElement = document.getElementById('downloadMessage');

    if (!password.trim()) {
        downloadMessageElement.textContent = 'Please enter a password.';
        return;
    }

    try {
        const response = await fetch('/download-excel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password }),
        });

        if (response.ok) {
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = 'clockin-data.xlsx';
            link.click();
            window.URL.revokeObjectURL(url);
            downloadMessageElement.textContent = 'File downloaded successfully!';
        } else {
            const error = await response.json();
            downloadMessageElement.textContent = error.error || 'Download failed.';
        }
    } catch (err) {
        console.error(err);
        downloadMessageElement.textContent = 'An error occurred while downloading the file.';
    }
});
